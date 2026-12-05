import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { limited, ipOf } from '@/lib/ratelimit'
import { linksMail } from '@/lib/mail'
// Reenvía por correo los enlaces de las facturas de un correo. Responde siempre igual para no revelar qué correos existen.
export async function POST(r: Request) {
  const { email } = await r.json().catch(() => ({}))
  const mail = String(email || '').trim().toLowerCase()
  const ok = NextResponse.json({ ok: true })
  if (mail.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return ok
  if ((await limited(`rc:ip:${ipOf(r)}`, 10, 3600)) || (await limited(`rc:mail:${mail}`, 3, 3600)))
    return NextResponse.json({ error: 'Demasiados intentos. Prueba más tarde.' }, { status: 429 })
  const [u] = await sql`select id from users where email = ${mail}`
  if (!u) return ok
  const invs = await sql`
    select id, account_number, title, cents, status, product_id from invoices where user_id = ${u.id}
    and (status = 'paid' or (status = 'pending' and expires_at > now())) order by id desc limit 10`
  if (invs.length) await linksMail(mail, invs as any)
  return ok
}
