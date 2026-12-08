import { NextResponse } from 'next/server'
import { stripe } from '@/lib/stripe'
import { confirmPayment } from '@/lib/confirm-payment'
export const runtime = 'nodejs'
export async function POST(r: Request) {
  let ev
  try {
    ev = stripe.webhooks.constructEvent(await r.text(), r.headers.get('stripe-signature')!, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch { return NextResponse.json({ error: 'Firma inválida' }, { status: 400 }) }

  if (ev.type === 'payment_intent.succeeded') await confirmPayment(ev.data.object)
  return NextResponse.json({ received: true })
}
