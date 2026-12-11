import { NextResponse } from 'next/server'
import { ACCOUNT, creds } from '@/lib/accounts'
import { stripeFor } from '@/lib/stripe'
import { confirmPayment } from '@/lib/confirm-payment'

export const runtime = 'nodejs'

export async function POST(r: Request, { params }: { params: { acc: string } }) {
  const { acc } = params
  if (acc !== ACCOUNT) return NextResponse.json({ error: 'Cuenta desconocida' }, { status: 404 })
  const { wh } = creds()
  let event
  try {
    event = stripeFor(acc).webhooks.constructEvent(
      await r.text(), r.headers.get('stripe-signature') || '', wh,
    )
  } catch {
    return NextResponse.json({ error: 'Firma inválida' }, { status: 400 })
  }
  if (event.type === 'payment_intent.succeeded') {
    try {
      await confirmPayment(event.data.object, acc)
    } catch (error) {
      console.error('No se pudo confirmar el pago', event.id, error)
      return NextResponse.json({ error: 'No se pudo confirmar el pago' }, { status: 500 })
    }
  }
  return NextResponse.json({ received: true })
}
