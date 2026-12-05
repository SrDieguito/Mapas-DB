import { NextResponse } from 'next/server'
import { stripe } from '@/lib/stripe'
import { sql } from '@/lib/db'
import { paidMail } from '@/lib/mail'
export const runtime = 'nodejs'
export async function POST(r: Request) {
  let ev
  try {
    ev = stripe.webhooks.constructEvent(await r.text(), r.headers.get('stripe-signature')!, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch { return NextResponse.json({ error: 'Firma inválida' }, { status: 400 }) }

  if (ev.type === 'payment_intent.succeeded') {
    const pi = ev.data.object as any
    // La cuenta de Stripe recibe pagos de otras webs: solo se procesan los que llevan nuestra marca.
    const id = Number(pi.metadata?.pasarela_invoice)
    if (!Number.isInteger(id) || id <= 0 || id > 2147483647) return NextResponse.json({ received: true, ignored: true })

    const paid = await sql.begin(async (tx: any) => {
      // Un solo UPDATE atómico: solo pasa si la factura sigue pendiente (idempotente) y el pago coincide
      // en cliente, importe y moneda con la factura.
      const [inv] = pi.currency === 'usd'
        ? await tx`update invoices set status = 'paid', paid_at = now()
                   where id = ${id} and status = 'pending' and cents = ${pi.amount_received}
                     and (stripe_payment_intent = ${pi.id} or (stripe_payment_intent is null
                     and user_id in (select id from users where customer = ${pi.customer})))
                   returning *`
        : []
      if (!inv) {
        const [ex] = await tx`select status from invoices where id = ${id}`
        if (ex?.status === 'pending') console.error(`Pago ${pi.id} no coincide con la factura ${id}; no se marca como pagada`)
        return null
      }
      if (inv.kind === 'funds') await tx`update users set balance = balance + ${inv.cents} where id = ${inv.user_id}`
      const [u] = await tx`select email from users where id = ${inv.user_id}`
      return { ...inv, email: u.email }
    })
    if (paid) await paidMail(paid.email, paid as any)
  }
  return NextResponse.json({ received: true })
}
