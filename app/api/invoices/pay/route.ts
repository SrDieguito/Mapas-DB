import { NextResponse } from 'next/server'
import { stripe } from '@/lib/stripe'
import { sql } from '@/lib/db'
import { getUser } from '@/lib/session'
import { limited, ipOf } from '@/lib/ratelimit'

const unavailable = () => NextResponse.json({ error: 'Esta factura ya no admite pago. Revisa su estado en Mi cuenta.' }, { status: 409 })

function report(operation: string, step: string, id: number, error: unknown) {
  const details = error as { type?: string; code?: string; param?: string; requestId?: string } | null
  const frames = error instanceof Error
    ? error.stack?.split('\n').filter(line => /^\s+at /.test(line)).slice(0, 4).map(line => line.trim())
    : undefined
  console.error('No se pudo preparar o confirmar el pago', {
    id, operation, step, name: error instanceof Error ? error.name : typeof error,
    type: details?.type, code: details?.code, param: details?.param, requestId: details?.requestId, frames,
  })
}

export async function POST(request: Request) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Inicia sesión para pagar.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const id = body?.id
  const token = body?.token
  const method = body?.method
  const operation = body?.operation ?? (token ? 'confirm' : 'prepare')
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647 ||
      !['prepare', 'setup', 'confirm', 'remove'].includes(operation) ||
      (operation === 'confirm' && !token && !method) || (operation === 'remove' && !method) ||
      (method !== undefined && (typeof method !== 'string' || !/^pm_[a-zA-Z0-9]{1,120}$/.test(method))) ||
      (token !== undefined && (typeof token !== 'string' || !/^ctoken_[a-zA-Z0-9]{1,120}$/.test(token))))
    return NextResponse.json({ error: 'Solicitud de pago no válida.' }, { status: 400 })

  const [available] = await sql`
    select id from invoices where id = ${id} and user_id = ${user.id} and status = 'pending' and expires_at > now()`
  if (!available) return unavailable()
  const action = operation === 'prepare' ? 'pay' : operation
  if ((await limited(`${action}:inv:${id}`, 6, 3600)) || (await limited(`${action}:ip:${ipOf(request)}`, 20, 3600)))
    return NextResponse.json({ error: 'Demasiados intentos. Prueba más tarde.' }, { status: 429 })

  let step = 'invoice'
  try {
    const payment = await sql.begin(async tx => {
      const [account] = await tx`select customer from users where id = ${user.id} for update`
      const [inv] = await tx`
        select id, cents, title, stripe_payment_intent from invoices
        where id = ${id} and user_id = ${user.id} and status = 'pending' and expires_at > clock_timestamp() for update`
      if (!inv) return null

      if (inv.stripe_payment_intent) {
        step = 'retrieve_payment_intent'
        const intent = await stripe.paymentIntents.retrieve(inv.stripe_payment_intent)
        return { intent, cents: Number(inv.cents), customer: String(intent.customer) }
      }

      let customer: string | null = account.customer
      if (customer) {
        step = 'retrieve_customer'
        try {
          const existing = await stripe.customers.retrieve(customer)
          if (existing.deleted) customer = null
        } catch (error) {
          if ((error as { code?: string }).code !== 'resource_missing') throw error
          customer = null
        }
      }
      if (!customer) {
        step = 'create_customer'
        const created = await stripe.customers.create({ email: user.email }, {
          idempotencyKey: `account-customer-${user.id}-${account.customer || 'new'}`,
        })
        customer = created.id
        await tx`update users set customer = ${customer} where id = ${user.id}`
      }
      if (operation !== 'confirm') return { intent: null, cents: Number(inv.cents), customer }

      step = 'create_payment_intent'
      const intent = await stripe.paymentIntents.create({
        amount: inv.cents,
        currency: 'usd',
        customer,
        payment_method_types: ['card'],
        description: inv.title || `Factura #${id}`,
        metadata: { pasarela_invoice: String(id) },
      }, { idempotencyKey: `invoice-payment-${id}` })
      step = 'save_payment_intent'
      await tx`update invoices set stripe_payment_intent = ${intent.id} where id = ${id}`
      return { intent, cents: Number(inv.cents), customer }
    })
    if (!payment) return unavailable()
    const { intent, cents, customer } = payment
    if (intent?.status === 'succeeded' || intent?.status === 'processing') return NextResponse.json({ pending: true })
    if (intent?.status === 'canceled') return unavailable()
    if (intent?.status === 'requires_action') return NextResponse.json({ actionSecret: intent.client_secret })

    if (operation === 'confirm' && intent) {
      if (method) {
        step = 'retrieve_payment_method'
        const card = await stripe.paymentMethods.retrieve(method)
        if (card.customer !== customer || card.type !== 'card')
          return NextResponse.json({ error: 'Selecciona una tarjeta de tu cuenta.' }, { status: 403 })
      }
      step = 'check_expiration'
      const [active] = await sql`
        select id from invoices where id = ${id} and status = 'pending' and expires_at > clock_timestamp()`
      if (!active) return unavailable()
      step = 'confirm_payment_intent'
      const confirmed = method
        ? await stripe.paymentIntents.confirm(intent.id, { payment_method: method, use_stripe_sdk: true })
        : await stripe.paymentIntents.confirm(intent.id, {
          confirmation_token: token, use_stripe_sdk: true,
        }, { idempotencyKey: `confirm-${intent.id}-${token}` })
      if (confirmed.status === 'requires_action') return NextResponse.json({ actionSecret: confirmed.client_secret })
      if (confirmed.status === 'succeeded' || confirmed.status === 'processing') return NextResponse.json({ pending: true })
      return NextResponse.json({ error: 'Stripe no pudo confirmar el pago. Revisa tu tarjeta e inténtalo de nuevo.' }, { status: 402 })
    }

    if (operation === 'setup') {
      step = 'create_setup_intent'
      const setup = await stripe.setupIntents.create({
        customer,
        usage: 'on_session',
        payment_method_types: ['card'],
      })
      return NextResponse.json({ setupSecret: setup.client_secret })
    }
    if (operation === 'remove') {
      step = 'remove_payment_method'
      const card = await stripe.paymentMethods.retrieve(method)
      if (card.customer !== customer || card.type !== 'card')
        return NextResponse.json({ error: 'Selecciona una tarjeta de tu cuenta.' }, { status: 403 })
      await stripe.paymentMethods.detach(method)
    }
    step = 'list_payment_methods'
    const cards = await stripe.paymentMethods.list({ customer, type: 'card', limit: 100 })
    return NextResponse.json({ cents, cards: cards.data.flatMap(({ id, card }) => card
      ? [{ id, brand: card.brand, last4: card.last4, month: card.exp_month, year: card.exp_year }]
      : []) })
  } catch (error) {
    report(operation, step, id, error)
    const details = error as { code?: string; type?: string } | null
    if (details?.type === 'StripeCardError')
      return NextResponse.json({ error: 'La tarjeta fue rechazada. Verifica los datos o elige otra tarjeta.' }, { status: 402 })
    if (details?.code === 'resource_missing')
      return NextResponse.json({ error: 'Stripe no encuentra el pago asociado. Contacta con soporte antes de volver a pagar.' }, { status: 409 })
    return NextResponse.json({ error: 'El servicio de pago no está disponible temporalmente. Intenta más tarde.' }, { status: 502 })
  }
}
