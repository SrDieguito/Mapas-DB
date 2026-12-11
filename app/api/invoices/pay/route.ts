import Stripe from 'stripe'
import { NextResponse } from 'next/server'
import { stripeFor, valid } from '@/lib/stripe'
import { customerOf, invoice } from '@/lib/db'
import { paymentUrl } from '@/lib/mail'
import { confirmPayment } from '@/lib/confirm-payment'
import { rateLimit } from '@/lib/ratelimit'

export const runtime = 'nodejs'

export async function POST(r: Request) {
  const blocked = rateLimit(r, 'invoices/pay', 15)
  if (blocked) return blocked
  const { id, a, t, pm } = (await r.json().catch(() => null)) ?? {}
  if (typeof a !== 'string' || !valid(a, id, t)) return NextResponse.json({ error: 'Enlace no válido' }, { status: 403 })
  const inv = await invoice(id, a)
  if (inv?.status === 'paid') return NextResponse.json({ status: 'paid' })
  if (!inv || inv.status !== 'pending') return NextResponse.json({ error: 'Esta factura ya no admite pago' }, { status: 409 })
  const customer = await customerOf(inv.user_id, a)
  const forbidden = () => NextResponse.json({ error: 'Tarjeta no válida' }, { status: 403 })
  if (!customer || typeof pm !== 'string' || !/^pm_[a-zA-Z0-9]+$/.test(pm)) return forbidden()

  const stripe = stripeFor(a)
  const card = await stripe.paymentMethods.retrieve(pm).catch((error: unknown) => {
    if (error instanceof Stripe.errors.StripeInvalidRequestError && error.code === 'resource_missing') return null
    throw error
  })
  const owner = typeof card?.customer === 'string' ? card.customer : card?.customer?.id
  if (card?.type !== 'card' || owner !== customer.customer) return forbidden()

  let payment: Stripe.PaymentIntent
  try {
    payment = await stripe.paymentIntents.create({
      amount: inv.cents, currency: 'usd', customer: customer.customer, payment_method: pm,
      payment_method_types: ['card'], confirm: true, use_stripe_sdk: true,
      return_url: paymentUrl(a, id, t),
      description: inv.title ?? undefined, metadata: { pasarela_invoice: String(id), account: a },
    }, { idempotencyKey: `inv-${id}-${pm}` })
  } catch (error) {
    if (error instanceof Stripe.errors.StripeError) {
      const intent = error.payment_intent
      if (intent?.status === 'requires_action' && intent.client_secret) {
        return NextResponse.json({ status: 'requires_action', client_secret: intent.client_secret })
      }
      if (error.code === 'authentication_required' || error.decline_code === 'authentication_required') {
        return NextResponse.json({ error: 'Tu banco exige verificación para esta tarjeta. Prueba con otra.' }, { status: 402 })
      }
      if (error.code === 'card_declined') {
        return NextResponse.json({ error: 'Tu banco rechazó esta tarjeta.', decline_code: error.decline_code }, { status: 402 })
      }
      console.error('Stripe rechazó el intento de pago', {
        invoiceId: id, type: error.type, code: error.code, param: error.param, requestId: error.requestId,
      })
    } else {
      console.error('No se pudo iniciar el pago', { invoiceId: id })
    }
    return NextResponse.json({ error: 'No se pudo completar el pago' }, { status: 402 })
  }
  if (payment.status === 'requires_action' && payment.client_secret) {
    return NextResponse.json({ status: 'requires_action', client_secret: payment.client_secret })
  }
  if (payment.status === 'succeeded') {
    return NextResponse.json({ status: await confirmPayment(payment, a) ? 'paid' : 'processing' })
  }
  if (payment.status === 'processing') return NextResponse.json({ status: 'processing' })
  return NextResponse.json({ error: 'Stripe no pudo completar el pago.' }, { status: 402 })
}
