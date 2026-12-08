import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { linksMail } from '@/lib/mail'
// Reenvía por correo los enlaces de las facturas de un correo. Responde siempre igual para no revelar qué correos existen.
export async function POST(r: Request) {
  const { email } = await r.json().catch(() => ({}))
  const mail = String(email || '').trim().toLowerCase()
  const ok = NextResponse.json({ ok: true })
  if (mail.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return ok
  const [u] = await sql`select id from users where email = ${mail}`
  if (!u) return ok
  const invs = await sql`select id, title, cents, status from invoices where user_id = ${u.id} order by id desc limit 10`
  if (invs.length) await linksMail(mail, invs as any)
  return ok
}
