import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { sign } from '@/lib/stripe'
import { limited, ipOf } from '@/lib/ratelimit'
import { invoiceMail } from '@/lib/mail'
import { account } from '@/lib/auth'
export async function POST(r: Request) {
  const { productId, email, amount } = await r.json().catch(() => ({}))
  const a = await account()
  const mail = a ? a.email : String(email || '').trim().toLowerCase()
  const pid = Number(productId)
  if (mail.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail) || !Number.isInteger(pid) || pid <= 0 || pid > 2147483647)
    return NextResponse.json({ error: 'Revisa el correo' }, { status: 400 })
  const [p] = await sql`select * from products where id = ${pid}`
  if (!p) return NextResponse.json({ error: 'Revisa el correo' }, { status: 400 })
  const donation = p.cents === 0
  const cents = donation ? Math.round(Number(amount) * 100) : p.cents
  if (donation && !(cents >= 100 && cents <= 50000)) return NextResponse.json({ error: 'Elige un monto entre $1 y $500' }, { status: 400 })
  if ((await limited(`co:ip:${ipOf(r)}`, 100, 3600)) || (await limited(`co:mail:${mail}`, 30, 3600)))
    return NextResponse.json({ error: 'Demasiados intentos. Prueba más tarde.' }, { status: 429 })
  await sql`insert into users(email) values(${mail}) on conflict (email) do nothing`
  const [u] = await sql`select id from users where email = ${mail}`
  // Si ya hay una factura pendiente de este producto para este correo, se reutiliza (evita llenar la base de facturas).
  let [inv] = donation ? [] : await sql`select id from invoices where user_id = ${u.id} and product_id = ${p.id} and status = 'pending' and account_id is not distinct from ${a?.id ?? null} order by id desc limit 1`
  let isNew = false
  if (!inv) {
    ;[inv] = await sql`insert into invoices(user_id, cents, kind, title, product_id, account_id, customer) values(${u.id}, ${cents}, ${donation ? 'donation' : 'product'}, ${donation ? 'Apoyo al proyecto' : p.name}, ${donation ? null : p.id}, ${a?.id ?? null}, ${a?.customer ?? null}) returning id`
    isNew = true
  }
  if (isNew) await invoiceMail(mail, { id: inv.id, title: donation ? 'Apoyo al proyecto' : p.name, cents })
  return NextResponse.json({ url: `/pay/${inv.id}?t=${sign(inv.id)}` })
}
