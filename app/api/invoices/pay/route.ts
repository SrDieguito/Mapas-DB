import { NextResponse } from 'next/server'
import { stripe, valid } from '@/lib/stripe'
import { invoice } from '@/lib/db'
import { limited, ipOf } from '@/lib/ratelimit'
export async function POST(r: Request) {
  const { id, t, pm } = await r.json().catch(() => ({}))
  if (!valid(id, t)) return NextResponse.json({ error: 'Enlace no válido' }, { status: 403 })
  const inv = await invoice(id)
  if (!inv || inv.status !== 'pending') return NextResponse.json({ error: 'Esta factura ya no admite pago' }, { status: 409 })
  if ((await limited(`pay:inv:${id}`, 6, 3600)) || (await limited(`pay:ip:${ipOf(r)}`, 20, 3600)))
    return NextResponse.json({ error: 'Demasiados intentos. Prueba más tarde.' }, { status: 429 })
  try {
    const card = await stripe.paymentMethods.retrieve(pm)
    if (card.customer !== inv.customer) return NextResponse.json({ error: 'Tarjeta no válida' }, { status: 403 })
    // off_session + confirm: cobra sin pantalla de 3D Secure. Si el banco la exige, falla.
    const pi = await stripe.paymentIntents.create(
      { amount: inv.cents, currency: 'usd', customer: inv.customer, payment_method: pm, off_session: true, confirm: true,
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
