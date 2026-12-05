import { NextResponse } from 'next/server'
import { stripe } from '@/lib/stripe'
import { sql } from '@/lib/db'
import { getUser } from '@/lib/session'
import { limited, ipOf } from '@/lib/ratelimit'

export async function POST(request: Request) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Inicia sesión para pagar.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const id = body?.id
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647)
    return NextResponse.json({ error: 'Factura no válida.' }, { status: 400 })

  const [invoice] = await sql`
    select id from invoices where id = ${id} and user_id = ${user.id} and status = 'pending'`
  if (!invoice) return NextResponse.json({ error: 'Esta factura ya no admite pago.' }, { status: 409 })
  if ((await limited(`pay:inv:${id}`, 6, 3600)) || (await limited(`pay:ip:${ipOf(request)}`, 20, 3600)))
    return NextResponse.json({ error: 'Demasiados intentos. Prueba más tarde.' }, { status: 429 })

  try {
    const payment = await sql.begin(async tx => {
      const [inv] = await tx`
        select id, cents, title, stripe_payment_intent from invoices
        where id = ${id} and user_id = ${user.id} and status = 'pending' for update`
      if (!inv) return null
      const [account] = await tx`select customer from users where id = ${user.id} for update`
      let customer: string = account.customer
      if (!customer) {
        const created = await stripe.customers.create({ email: user.email }, { idempotencyKey: `account-customer-${user.id}` })
        customer = created.id
        await tx`update users set customer = ${customer} where id = ${user.id}`
      }

      if (inv.stripe_payment_intent) {
        return { customer, intent: await stripe.paymentIntents.retrieve(inv.stripe_payment_intent) }
      }

      const intent = await stripe.paymentIntents.create({
        amount: inv.cents,
        currency: 'usd',
        customer,
        payment_method_types: ['card'],
        description: inv.title || `Factura #${id}`,
        metadata: { pasarela_invoice: String(id) },
      }, { idempotencyKey: `invoice-payment-${id}` })
      await tx`update invoices set stripe_payment_intent = ${intent.id} where id = ${id}`
      return { customer, intent }
    })
    if (!payment) return NextResponse.json({ error: 'Esta factura ya no admite pago.' }, { status: 409 })
    const { intent, customer } = payment
    if (intent.status === 'succeeded' || intent.status === 'processing') {
      return NextResponse.json({ pending: true })
    }
    if (intent.status === 'canceled' || !intent.client_secret) {
      return NextResponse.json({ error: 'Este pago ya no está disponible.' }, { status: 409 })
    }
    const session = await stripe.customerSessions.create({
      customer,
      components: {
        payment_element: {
          enabled: true,
          features: {
            payment_method_save: 'enabled',
            payment_method_save_usage: 'on_session',
            payment_method_redisplay: 'enabled',
            payment_method_remove: 'enabled',
          },
        },
      },
    })
    return NextResponse.json({ secret: intent.client_secret, customerSecret: session.client_secret })
  } catch (error) {
    console.error('No se pudo preparar el pago', id, error instanceof Error ? error.name : 'Error')
    return NextResponse.json({ error: 'No pudimos abrir el formulario de pago. Intenta de nuevo.' }, { status: 502 })
  }
}
