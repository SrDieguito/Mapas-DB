'use server'

import { createHmac, randomInt } from 'node:crypto'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { sql } from '@/lib/db'
import { canSendMail, sendMail } from '@/lib/mail'
import { checkPassword, hashPassword, validPassword } from '@/lib/password'
import { limited } from '@/lib/ratelimit'
import { endSession, newToken, startSession, tokenHash } from '@/lib/session'

const field = (form: FormData, key: string) => String(form.get(key) || '')
const address = (form: FormData) => field(form, 'email').trim().toLowerCase()
const validAddress = (email: string) => email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
const target = (form: FormData) => {
  const next = field(form, 'next')
  return /^\/pay\/[1-9]\d{0,9}$/.test(next) ? next : '/cuenta'
}
const client = () => (headers().get('x-forwarded-for') || '').split(',')[0].trim() || 'local'
const registrationHash = (token: string) => tokenHash(`registration:${token}`)
const recoveryHash = (id: number, code: string) => createHmac('sha256', process.env.LINK_SECRET!)
  .update(`password-reset:${id}:${code}`).digest('hex')

function go(mode: string, state: string, next = '/cuenta', token?: string): never {
  const params = new URLSearchParams({ modo: mode, estado: state, next })
  if (token) params.set('token', token)
  redirect(`/cuenta?${params}`)
}

export async function login(form: FormData) {
  const email = address(form)
  const next = target(form)
  if (!validAddress(email)) go('acceso', 'credenciales', next)
  if (await limited(`password:ip:${client()}`, 30, 900) || await limited(`password:mail:${email}`, 10, 900))
    go('acceso', 'limite', next)
  const [user] = await sql`select id, password_hash from users where email = ${email}`
  if (!await checkPassword(field(form, 'password'), user?.password_hash) ||
      !await startSession(user.id, user.password_hash)) go('acceso', 'credenciales', next)
  redirect(next)
}

export async function requestRegistration(form: FormData) {
  const email = address(form)
  const next = target(form)
  if (!validAddress(email)) go('registro', 'correo', next)
  if (!canSendMail()) go('registro', 'error', next)
  if (await limited(`register:ip:${client()}`, 10, 900) || await limited(`register:mail:${email}`, 3, 900))
    go('registro', 'enviado', next)
  const [existing] = await sql`select password_hash from users where email = ${email}`
  if (existing?.password_hash) go('registro', 'enviado', next)

  const token = newToken()
  const hash = registrationHash(token)
  await sql`delete from account_links where expires_at <= now()`
  await sql`
    insert into account_links(token_hash, email, destination, expires_at)
    values (${hash}, ${email}, ${next}, now() + interval '15 minutes')`
  const url = new URL('/cuenta', process.env.BASE_URL || 'http://localhost:3000')
  url.searchParams.set('modo', 'activar')
  url.searchParams.set('token', token)
  const sent = await sendMail(email, 'Confirma tu correo', `<p><a href="${url.href.replaceAll('&', '&amp;')}">Crear contraseña</a>. El enlace caduca en 15 minutos.</p>`,
    `Crear contraseña: ${url.href}\nEl enlace caduca en 15 minutos.`)
  if (!sent) await sql`delete from account_links where token_hash = ${hash}`
  go('registro', 'enviado', next)
}

export async function register(form: FormData) {
  const token = field(form, 'token')
  const password = field(form, 'password')
  if (!/^[a-f0-9]{64}$/.test(token)) go('registro', 'caducado')
  if (!validPassword(password)) go('activar', 'contrasena', '/cuenta', token)
  const [active] = await sql`select 1 from account_links where token_hash = ${registrationHash(token)} and expires_at > now()`
  if (!active) go('registro', 'caducado')
  const hash = await hashPassword(password)
  const destination = await sql.begin(async tx => {
    const [link] = await tx`
      delete from account_links where token_hash = ${registrationHash(token)} and expires_at > now()
      returning email, destination`
    if (!link) return null
    const [user] = await tx`
      insert into users(email, password_hash) values (${link.email}, ${hash})
      on conflict (email) do update set password_hash = excluded.password_hash
      where users.password_hash is null returning id`
    if (!user) return null
    await tx`delete from account_sessions where user_id = ${user.id}`
    return String(link.destination)
  })
  if (!destination) go('registro', 'caducado')
  go('acceso', 'creada', destination)
}

export async function requestReset(form: FormData) {
  const email = address(form)
  const next = target(form)
  if (!validAddress(email)) go('recuperar', 'correo', next)
  if (!canSendMail()) go('recuperar', 'error', next)
  if (await limited(`reset-send:ip:${client()}`, 10, 900) || await limited(`reset-send:mail:${email}`, 3, 900))
    go('codigo', 'enviado', next)
  const [user] = await sql`select id from users where email = ${email} and password_hash is not null`
  if (user) {
    const code = String(randomInt(0, 1000000)).padStart(6, '0')
    const hash = recoveryHash(user.id, code)
    const [reset] = await sql`
      insert into password_resets(user_id, code_hash, expires_at)
      values (${user.id}, ${hash}, now() + interval '10 minutes')
      on conflict (user_id) do update
      set code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0
      where password_resets.expires_at <= now() + interval '9 minutes'
      returning user_id`
    if (reset) {
      const text = `Tu código para restablecer la contraseña es ${code}. Caduca en 10 minutos.`
      const sent = await sendMail(email, 'Código para restablecer tu contraseña', `<p>${text}</p>`, text)
      if (!sent) await sql`delete from password_resets where user_id = ${user.id} and code_hash = ${hash}`
    }
  }
  go('codigo', 'enviado', next)
}

export async function resetPassword(form: FormData) {
  const email = address(form)
  const code = field(form, 'code').trim()
  const password = field(form, 'password')
  const next = target(form)
  if (!validAddress(email) || !/^\d{6}$/.test(code)) go('codigo', 'codigo', next)
  if (!validPassword(password)) go('codigo', 'contrasena', next)
  if (await limited(`reset-verify:ip:${client()}`, 30, 900)) go('codigo', 'limite', next)
  const hash = await hashPassword(password)
  const changed = await sql.begin(async tx => {
    const [user] = await tx`select id from users where email = ${email} for update`
    if (!user) return false
    const [attempt] = await tx`
      update password_resets set attempts = attempts + 1
      where user_id = ${user.id} and expires_at > now() and attempts < 5
      returning code_hash = ${recoveryHash(user.id, code)} as matches`
    if (!attempt?.matches) return false
    await tx`update users set password_hash = ${hash} where id = ${user.id}`
    await tx`delete from password_resets where user_id = ${user.id}`
    await tx`delete from account_sessions where user_id = ${user.id}`
    return true
  })
  if (!changed) go('codigo', 'codigo', next)
  await endSession()
  go('acceso', 'actualizada', next)
}

export async function logout() {
  await endSession()
  redirect('/cuenta')
}
