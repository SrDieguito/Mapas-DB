import { sql } from './db'

// true = demasiados intentos (bloquear). Si no se supera el límite, registra este intento.
export async function limited(key: string, max: number, windowSec: number) {
  if (process.env.RATE_LIMIT_OFF === '1') return false
  const now = Math.floor(Date.now() / 1000)
  if (Math.random() < 0.02) await sql`delete from hits where ts < ${now - 86400}`
  const [{ c }] = await sql`select count(*)::int as c from hits where k = ${key} and ts > ${now - windowSec}`
  if (c >= max) return true
  await sql`insert into hits(k, ts) values(${key}, ${now})`
  return false
}

// IP del cliente. En Vercel x-forwarded-for lo pone la plataforma. En local sale 'local'.
export const ipOf = (r: Request) =>
  (r.headers.get('x-forwarded-for') || '').split(',')[0].trim() || r.headers.get('x-real-ip') || 'local'
