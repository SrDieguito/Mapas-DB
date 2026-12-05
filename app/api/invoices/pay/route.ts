import { NextResponse } from 'next/server'
import { stripe } from '@/lib/stripe'
import { sql } from '@/lib/db'
import { getUser } from '@/lib/session'
import { limited, ipOf } from '@/lib/ratelimit'

const unavailable = () => NextResponse.json({ error: 'Esta factura ya no admite pago. Revisa su estado en Mi cuenta.' }, { status: 409 })

function report(operation: string, id: number, error: unknown) {
  const details = error as { type?: string; code?: string; param?: string; requestId?: string }
  console.error(operation, { id, type: details.type, code: details.code, param: details.param, requestId: details.requestId })
}

export async function POST(request: Request) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Inicia sesión para pagar.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const id = body?.id
  const token = body?.token
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647 ||
      (token !== undefined && (typeof token !== 'string' || !/^ctoken_[a-zA-Z0-9]{1,120}$/.test(token))))
    return NextResponse.json({ error: 'Solicitud de pago no válida.' }, { status: 400 })

  const [available] = await sql`
    select id from invoices where id = ${id} and user_id = ${user.id} and status = 'pending' and expires_at > now()`
  if (!available) return unavailable()
  const action = token ? 'confirm' : 'pay'
  if ((await limited(`${action}:inv:${id}`, 6, 3600)) || (await limited(`${action}:ip:${ipOf(request)}`, 20, 3600)))
    return NextResponse.json({ error: 'Demasiados intentos. Prueba más tarde.' }, { status: 429 })

  try {
    const payment = await sql.begin(async tx => {
      const [account] = await tx`select customer from users where id = ${user.id} for update`
      const [inv] = await tx`
        select id, cents, title, stripe_payment_intent from invoices
        where id = ${id} and user_id = ${user.id} and status = 'pending' and expires_at > clock_timestamp() for update`
      if (!inv) return null

      if (inv.stripe_payment_intent) {
        const intent = await stripe.paymentIntents.retrieve(inv.stripe_payment_intent)
        return { intent, cents: Number(inv.cents), customer: String(intent.customer) }
      }

      let customer: string | null = account.customer
      if (customer) {
        try {
          const existing = await stripe.customers.retrieve(customer)
          if (existing.deleted) customer = null
        } catch (error) {
          if ((error as { code?: string }).code !== 'resource_missing') throw error
          customer = null
        }
      }
      if (!customer) {
        const created = await stripe.customers.create({ email: user.email }, {
          idempotencyKey: `account-customer-${user.id}-${account.customer || 'new'}`,
        })
        customer = created.id
        await tx`update users set customer = ${customer} where id = ${user.id}`
      }
      if (!token) return { intent: null, cents: Number(inv.cents), customer }

      const intent = await stripe.paymentIntents.create({
        amount: inv.cents,
        currency: 'usd',
        customer,
        payment_method_types: ['card'],
        description: inv.title || `Factura #${id}`,
        metadata: { pasarela_invoice: String(id) },
      }, { idempotencyKey: `invoice-payment-${id}` })
      await tx`update invoices set stripe_payment_intent = ${intent.id} where id = ${id}`
      return { intent, cents: Number(inv.cents), customer }
    })
    if (!payment) return unavailable()
    const { intent, cents, customer } = payment
    if (intent?.status === 'succeeded' || intent?.status === 'processing') return NextResponse.json({ pending: true })
    if (intent?.status === 'canceled') return unavailable()
    if (intent?.status === 'requires_action') return NextResponse.json({ actionSecret: intent.client_secret })

    if (token && intent) {
      const [active] = await sql`
        select id from invoices where id = ${id} and status = 'pending' and expires_at > clock_timestamp()`
      if (!active) return unavailable()
      const confirmed = await stripe.paymentIntents.confirm(intent.id, { confirmation_token: token, use_stripe_sdk: true }, {
        idempotencyKey: `confirm-${intent.id}-${token}`,
      })
      if (confirmed.status === 'requires_action') return NextResponse.json({ actionSecret: confirmed.client_secret })
      if (confirmed.status === 'succeeded' || confirmed.status === 'processing') return NextResponse.json({ pending: true })
      return NextResponse.json({ error: 'Stripe no pudo confirmar el pago. Revisa tu tarjeta e inténtalo de nuevo.' }, { status: 402 })
    }

    try {
      const session = await stripe.customerSessions.create({
        customer,
        components: {
          payment_element: {
            enabled: true,
            features: {
              payment_method_save: 'enabled', payment_method_save_usage: 'on_session',
              payment_method_redisplay: 'enabled', payment_method_remove: 'enabled',
            },
          },
        },
      })
      return NextResponse.json({ cents, customerSecret: session.client_secret })
    } catch (error) {
      report('Stripe no habilitó tarjetas guardadas', id, error)
      return NextResponse.json({ cents })
    }
  } catch (error) {
    report('No se pudo preparar o confirmar el pago', id, error)
    const details = error as { code?: string; type?: string }
    if (details.type === 'StripeCardError')
      return NextResponse.json({ error: 'La tarjeta fue rechazada. Verifica los datos o elige otra tarjeta.' }, { status: 402 })
    if (details.code === 'resource_missing')
      return NextResponse.json({ error: 'Stripe no encuentra el pago asociado. Contacta con soporte antes de volver a pagar.' }, { status: 409 })
    return NextResponse.json({ error: 'El servicio de pago no está disponible temporalmente. Intenta más tarde.' }, { status: 502 })
  }
}
