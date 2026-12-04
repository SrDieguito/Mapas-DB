import { cookies } from 'next/headers'
import { createHmac, randomBytes, scrypt as _s, timingSafeEqual } from 'crypto'
import { promisify } from 'util'
import { sql } from './db'
const scrypt = promisify(_s) as (p: string, s: Buffer, n: number) => Promise<Buffer>
const mac = (v: string) => createHmac('sha256', process.env.LINK_SECRET!).update('sid:' + v).digest('hex')
export async function hashPw(pw: string) {
  const s = randomBytes(16)
  return `${s.toString('hex')}:${(await scrypt(pw, s, 64)).toString('hex')}`
}
export async function checkPw(pw: string, stored: string) {
  const [s, h] = stored.split(':')
  const a = Buffer.from(h, 'hex'), b = await scrypt(pw, Buffer.from(s, 'hex'), 64)
  return a.length === b.length && timingSafeEqual(a, b)
}
export function startSession(id: number) {
  const v = `${id}.${Date.now() + 30 * 864e5}`
  cookies().set('sid', `${v}.${mac(v)}`, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 30 * 86400 })
}
export const endSession = () => cookies().delete('sid')
export async function account() {
  const c = cookies().get('sid')?.value
  if (!c) return null
  const [id, exp, sig] = c.split('.'), v = `${id}.${exp}`
  const a = Buffer.from(mac(v)), b = Buffer.from(sig || '')
  if (a.length !== b.length || !timingSafeEqual(a, b) || Date.now() > Number(exp)) return null
  const [row] = await sql`select id, email, customer from accounts where id = ${Number(id)}`
  return (row as any) || null
}
// Una factura de cuenta solo la usa su dueño con sesión. Las tarjetas guardadas son del cliente de la cuenta, nunca del correo.
export const canUse = (inv: any, a: any) => !inv.account_id || a?.id === inv.account_id
export const custOf = (inv: any, a: any) => (inv.account_id ? a?.customer : inv.customer) || null
