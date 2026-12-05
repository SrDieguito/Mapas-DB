import { createHash, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { sql } from './db'

const cookie = 'pasarela_session'
const lifetime = 30 * 24 * 60 * 60
export const newToken = () => randomBytes(32).toString('hex')
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')

export async function getUser() {
  const token = cookies().get(cookie)?.value
  if (!token) return null
  const [user] = await sql<{ id: number; email: string }[]>`
    select u.id, u.email from account_sessions s join users u on s.user_id = u.id
    where s.token_hash = ${tokenHash(token)} and s.expires_at > now() and u.password_hash is not null`
  return user ?? null
}

export async function endSession() {
  const token = cookies().get(cookie)?.value
  if (!token) return
  await sql`delete from account_sessions where token_hash = ${tokenHash(token)}`
  cookies().set(cookie, '', { path: '/', maxAge: 0 })
}

export async function startSession(userId: number, passwordHash: string) {
  const token = newToken()
  const started = await sql.begin(async tx => {
    const [user] = await tx`
      select id from users where id = ${userId} and password_hash = ${passwordHash} for update`
    if (!user) return false
    await tx`delete from account_sessions where expires_at <= now()`
    await tx`
      insert into account_sessions(token_hash, user_id, expires_at)
      values (${tokenHash(token)}, ${user.id}, now() + interval '30 days')`
    return true
  })
  if (!started) return false
  await endSession()
  cookies().set(cookie, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
    path: '/', maxAge: lifetime,
  })
  return true
}
