import { NextResponse } from 'next/server'
import { stripe, valid } from '@/lib/stripe'
import { sql, invoice } from '@/lib/db'
import { limited, ipOf } from '@/lib/ratelimit'
import { account, canUse, custOf } from '@/lib/auth'
export async function POST(r: Request) {
  const { id, t } = await r.json().catch(() => ({}))
  if (!valid(id, t)) return NextResponse.json({ error: 'Enlace no válido' }, { status: 403 })
  const inv = await invoice(id)
  if (!inv || inv.status !== 'pending') return NextResponse.json({ error: 'Esta factura ya no admite pago' }, { status: 409 })
  if ((await limited(`setup:inv:${id}`, 6, 3600)) || (await limited(`setup:ip:${ipOf(r)}`, 15, 3600)))
    return NextResponse.json({ error: 'Demasiados intentos. Prueba más tarde.' }, { status: 429 })
  const a = await account()
  if (!canUse(inv, a)) return NextResponse.json({ error: 'Inicia sesión para pagar esta factura' }, { status: 403 })
  let c = custOf(inv, a)
  if (!c) {
    c = (await stripe.customers.create({ email: inv.email })).id
    if (inv.account_id) await sql`update accounts set customer = ${c} where id = ${inv.account_id}`
  }
  await sql`update invoices set customer = ${c} where id = ${inv.id}`
  const si = await stripe.setupIntents.create({ customer: c, usage: 'off_session', payment_method_types: ['card'] })
  return NextResponse.json({ secret: si.client_secret })
}
