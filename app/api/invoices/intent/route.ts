import { NextResponse } from 'next/server'
import { stripe, valid } from '@/lib/stripe'
import { invoice, sql } from '@/lib/db'
import { account, canUse, custOf } from '@/lib/auth'
import { limited, ipOf } from '@/lib/ratelimit'
// Pago en un solo paso: se crea el PaymentIntent y el navegador lo confirma (Stripe.js muestra el 3D Secure una vez).
export async function POST(r: Request) {
  const { id, t, pm, save } = await r.json().catch(() => ({}))
  if (!valid(id, t)) return NextResponse.json({ error: 'Enlace no válido' }, { status: 403 })
  const inv = await invoice(id)
  if (!inv || inv.status !== 'pending') return NextResponse.json({ error: 'Esta factura ya no admite pago' }, { status: 409 })
  if ((await limited(`pay:inv:${id}`, 30, 3600)) || (await limited(`pay:ip:${ipOf(r)}`, 100, 3600)))
    return NextResponse.json({ error: 'Demasiados intentos. Prueba más tarde.' }, { status: 429 })
  const a = await account()
  if (!canUse(inv, a)) return NextResponse.json({ error: 'Inicia sesión para pagar esta factura' }, { status: 403 })
  try {
    let cust = custOf(inv, a)
    if (inv.account_id && !cust) {
      cust = (await stripe.customers.create({ email: inv.email })).id
      await sql`update accounts set customer = ${cust} where id = ${inv.account_id}`
    }
    if (pm) {
      const card = await stripe.paymentMethods.retrieve(pm)
      if (!cust || card.customer !== cust) return NextResponse.json({ error: 'Tarjeta no válida' }, { status: 403 })
    }
    await sql`update invoices set customer = ${cust} where id = ${inv.id}`
    const pi = await stripe.paymentIntents.create({
      amount: inv.cents, currency: 'usd', payment_method_types: ['card'], description: inv.title,
      metadata: { pasarela_invoice: String(id) },
      ...(cust ? { customer: cust } : {}),
      ...(pm ? { payment_method: pm } : {}),
      ...(save && cust ? { setup_future_usage: 'on_session' as const } : {}),
    })
    return NextResponse.json({ secret: pi.client_secret })
  } catch (e: any) {
    return NextResponse.json({ error: e.raw?.message || 'No se pudo iniciar el pago' }, { status: 500 })
  }
}
