import { NextResponse } from 'next/server'
import { stripe, valid } from '@/lib/stripe'
import { invoice, sql } from '@/lib/db'
import { account, canUse, custOf } from '@/lib/auth'
import { limited, ipOf } from '@/lib/ratelimit'
export async function POST(r: Request) {
  const { id, t, pm } = await r.json().catch(() => ({}))
  if (!valid(id, t)) return NextResponse.json({ error: 'Enlace no válido' }, { status: 403 })
  const inv = await invoice(id)
  if (!inv || inv.status !== 'pending') return NextResponse.json({ error: 'Esta factura ya no admite pago' }, { status: 409 })
  if ((await limited(`pay:inv:${id}`, 6, 3600)) || (await limited(`pay:ip:${ipOf(r)}`, 20, 3600)))
    return NextResponse.json({ error: 'Demasiados intentos. Prueba más tarde.' }, { status: 429 })
  const a = await account()
  if (!canUse(inv, a)) return NextResponse.json({ error: 'Inicia sesión para pagar esta factura' }, { status: 403 })
  const cust = custOf(inv, a)
  try {
    const card = await stripe.paymentMethods.retrieve(pm)
    if (!cust || card.customer !== cust) return NextResponse.json({ error: 'Tarjeta no válida' }, { status: 403 })
    await sql`update invoices set customer = ${cust} where id = ${inv.id}`
    // off_session + confirm: cobra sin pantalla de 3D Secure. Si el banco la exige, falla.
    const pi = await stripe.paymentIntents.create(
      { amount: inv.cents, currency: 'usd', customer: cust, payment_method: pm, off_session: true, confirm: true,
        description: inv.title, metadata: { pasarela_invoice: String(id) } },
      { idempotencyKey: `inv-${id}-${pm}` })
    return NextResponse.json({ status: pi.status }) // el webhook marca la factura como pagada
  } catch (e: any) {
    const msg = e.code === 'authentication_required'
      ? 'Tu banco exige verificación para esta tarjeta. Prueba con otra.'
      : e.raw?.message || 'No se pudo completar el pago'
    return NextResponse.json({ error: msg }, { status: 402 })
  }
}
