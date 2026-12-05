import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { sign } from '@/lib/stripe'
import { limited, ipOf } from '@/lib/ratelimit'
import { invoiceMail } from '@/lib/mail'
export async function POST(r: Request) {
  const { productId, email, amount } = await r.json().catch(() => ({}))
  const mail = String(email || '').trim().toLowerCase()
  const pid = Number(productId)
  if (mail.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail) || !Number.isInteger(pid) || pid <= 0 || pid > 2147483647)
    return NextResponse.json({ error: 'Revisa el correo' }, { status: 400 })
  const [p] = await sql`select * from products where id = ${pid}`
  if (!p) return NextResponse.json({ error: 'Revisa el correo' }, { status: 400 })
  const donation = p.cents === 0
  const cents = donation ? Math.round(Number(amount) * 100) : p.cents
  if (donation && !(cents >= 100 && cents <= 50000)) return NextResponse.json({ error: 'Elige un monto entre $1 y $500' }, { status: 400 })
  if ((await limited(`co:ip:${ipOf(r)}`, 20, 3600)) || (await limited(`co:mail:${mail}`, 10, 3600)))
    return NextResponse.json({ error: 'Demasiados intentos. Prueba más tarde.' }, { status: 429 })
  const { inv, isNew } = await sql.begin(async tx => {
    await tx`insert into users(email) values(${mail}) on conflict (email) do nothing`
    const [u] = await tx`select id from users where email = ${mail} for update`
    if (!donation) {
      const [existing] = await tx`
        select id from invoices where user_id = ${u.id} and product_id = ${p.id}
        and status = 'pending' and expires_at > now() order by id desc limit 1`
      if (existing) return { inv: existing, isNew: false }
    }
    const [inv] = await tx`
      insert into invoices(user_id, cents, kind, title, product_id, account_number)
      values (${u.id}, ${cents}, ${donation ? 'donation' : 'product'}, ${donation ? 'Apoyo al proyecto' : p.name},
              ${donation ? null : p.id},
              (select coalesce(max(account_number), 0) + 1 from invoices where user_id = ${u.id}))
      returning id, account_number, title, cents`
    return { inv, isNew: true }
  })
  if (isNew) await invoiceMail(mail, inv as { id: number; account_number: number; title: string; cents: number })
  return NextResponse.json({ url: `/pay/${inv.id}?t=${sign(inv.id)}` })
}
