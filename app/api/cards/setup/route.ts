import { NextResponse } from 'next/server'
import { stripeFor, valid } from '@/lib/stripe'
import { sql, invoice, customerOf } from '@/lib/db'
import { rateLimit } from '@/lib/ratelimit'

export const runtime = 'nodejs'

export async function POST(r: Request) {
  const blocked = rateLimit(r, 'cards/setup', 10)
  if (blocked) return blocked
  const { id, a, t } = (await r.json().catch(() => null)) ?? {}
  if (typeof a !== 'string' || !valid(a, id, t)) return NextResponse.json({ error: 'Enlace no válido' }, { status: 403 })
  const inv = await invoice(id, a)
  if (!inv || inv.status !== 'pending') return NextResponse.json({ error: 'Esta factura ya no admite pago' }, { status: 409 })
  const stripe = stripeFor(a)
  const customer = await sql.begin(async tx => {
    await tx`select id from users where id = ${inv.user_id} for no key update`
    const existing = await customerOf(inv.user_id, a, tx)
    if (existing) return existing
    const created = await stripe.customers.create({ email: inv.email }, { idempotencyKey: `customer-${a}-${inv.user_id}` })
    await tx`insert into customers(user_id, account, customer) values(${inv.user_id}, ${a}, ${created.id})
      on conflict (user_id, account) do nothing`
    return customerOf(inv.user_id, a, tx)
  })
  if (!customer) throw new Error('No se pudo guardar el cliente de Stripe')
  const si = await stripe.setupIntents.create({ customer: customer.customer, usage: 'off_session', payment_method_types: ['card'] })
  return NextResponse.json({ secret: si.client_secret })
}
