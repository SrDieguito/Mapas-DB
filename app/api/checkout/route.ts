import { NextResponse } from 'next/server'
import { ACCOUNT } from '@/lib/accounts'
import { sql } from '@/lib/db'
import { payPath, invoiceMail } from '@/lib/mail'
import { rateLimit } from '@/lib/ratelimit'

export const runtime = 'nodejs'

export async function POST(r: Request) {
  const blocked = rateLimit(r, 'checkout', 10)
  if (blocked) return blocked
  const { productId, email, amount } = (await r.json().catch(() => null)) ?? {}
  const mail = String(email || '').trim().toLowerCase()
  const pid = Number(productId)
  if (mail.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail) || !Number.isInteger(pid) || pid <= 0 || pid > 2147483647)
    return NextResponse.json({ error: 'Revisa el correo' }, { status: 400 })
  const [p] = await sql<{ id: number; name: string; cents: number }[]>`select id, name, cents from products where id = ${pid}`
  if (!p) return NextResponse.json({ error: 'Revisa el correo' }, { status: 400 })
  const donation = p.cents === 0
  const cents = donation ? Math.round(Number(amount) * 100) : p.cents
  if (donation && !(cents >= 100 && cents <= 50000)) return NextResponse.json({ error: 'Elige un monto entre $1 y $500' }, { status: 400 })
  await sql`insert into users(email) values(${mail}) on conflict (email) do nothing`
  const [u] = await sql<{ id: number }[]>`select id from users where email = ${mail}`
  const title = donation ? 'Apoyo al proyecto' : p.name
  const conflict = donation ? sql`` : sql`on conflict (user_id, product_id) where status = 'pending' do nothing`
  const [inv] = await sql<{ id: number; account: string }[]>`
    insert into invoices(user_id, cents, kind, title, product_id, account)
    values(${u.id}, ${cents}, ${donation ? 'donation' : 'product'}, ${title}, ${donation ? null : p.id}, ${ACCOUNT})
    ${conflict}
    returning id, account`
  if (inv) {
    await invoiceMail(mail, { ...inv, title, cents })
    return NextResponse.json({ url: payPath(inv.account, inv.id) })
  }
  if (donation)
    return NextResponse.json({ error: 'No pudimos crear la factura de la donación.' }, { status: 500 })

  const [pending] = await sql<{ id: number; account: string | null }[]>`
    select id, account from invoices where user_id = ${u.id} and product_id = ${pid} and status = 'pending'`
  if (!pending)
    return NextResponse.json({ error: 'No encontramos la factura pendiente. Intenta de nuevo.' }, { status: 500 })
  if (pending.account !== ACCOUNT)
    return NextResponse.json({ error: 'No pudimos recuperar la factura. Intenta de nuevo.' }, { status: 409 })
  return NextResponse.json({ url: payPath(pending.account, pending.id) })
}
