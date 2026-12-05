'use client'

import { useState, type FormEvent } from 'react'
import { loadStripe } from '@stripe/stripe-js'
import { AddressElement, CardElement, Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js'

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PK!)

type SavedCard = { id: string; brand: string; last4: string; month: number; year: number }
type PaymentOptions = { cents: number; cards: SavedCard[] }

async function paymentRequest(id: number, operation = 'prepare', payment?: { token?: string; method?: string }) {
  const response = await fetch('/api/invoices/pay', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, operation, ...payment }),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'No pudimos procesar el pago.')
  return data
}

function Confirmation() {
  return <div className="box">
    <p role="status">Stripe está confirmando el pago. La descarga estará disponible cuando se acredite.</p>
    <button className="sec" onClick={() => location.reload()}>Actualizar factura</button>
  </div>
}

function Payment({ id, email }: { id: number; email: string }) {
  const stripe = useStripe()
  const elements = useElements()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!stripe || !elements || busy) return
    setBusy(true)
    setError('')
    try {
      const validation = await elements.submit()
      if (validation.error) {
        setError(validation.error.message || 'Revisa tus datos de facturación y pago.')
        return
      }
      const result = await stripe.createConfirmationToken({
        elements,
        params: { return_url: new URL(`/pay/${id}`, location.origin).href },
      })
      if (result.error) {
        setError(result.error.message || 'No se pudo completar el pago.')
        return
      }
      const data = await paymentRequest(id, 'confirm', { token: result.confirmationToken.id })
      if (data.actionSecret) {
        const action = await stripe.handleNextAction({ clientSecret: data.actionSecret })
        if (action.error) {
          setError(action.error.message || 'El banco no pudo verificar el pago.')
          return
        }
      }
      setSubmitted(true)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Comprueba el estado de la factura antes de volver a intentar.')
    } finally {
      setBusy(false)
    }
  }

  if (submitted) return <Confirmation />
  return (
    <form className="box buy" onSubmit={pay}>
      <h2>Datos de facturación</h2>
      <AddressElement options={{ mode: 'billing' }} />
      <h2>Forma de pago</h2>
      <PaymentElement options={{ defaultValues: { billingDetails: { email } } }} />
      {error && <p className="err" role="alert">{error}</p>}
      <button disabled={!stripe || !elements || busy}>{busy ? 'Procesando…' : 'Pagar factura'}</button>
    </form>
  )
}

function SavedCards({ id, email, payment, onChange }: {
  id: number; email: string; payment: PaymentOptions; onChange: (payment: PaymentOptions) => void
}) {
  const stripe = useStripe()
  const elements = useElements()
  const { cards } = payment
  const [selected, setSelected] = useState(cards[0]?.id || '')
  const [adding, setAdding] = useState(cards.length === 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitted, setSubmitted] = useState(false)

  async function run(operation: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await operation()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const card = elements?.getElement(CardElement)
    if (!stripe || !card) return
    const fields = new FormData(event.currentTarget)
    void run(async () => {
      const data = await paymentRequest(id, 'setup')
      if (!data.setupSecret) throw new Error('No pudimos preparar la tarjeta.')
      const result = await stripe.confirmCardSetup(data.setupSecret, {
        payment_method: {
          card,
          billing_details: {
            name: String(fields.get('cardholder')).trim(),
            email,
            address: { postal_code: String(fields.get('postal')).trim() },
          },
        },
      })
      if (result.error) throw new Error(result.error.message || 'No se pudo guardar la tarjeta.')
      const updated = await paymentRequest(id)
      if (!Array.isArray(updated.cards)) throw new Error('Actualiza la factura para ver tus tarjetas.')
      onChange({ cents: payment.cents, cards: updated.cards })
      const method = result.setupIntent.payment_method
      setSelected(typeof method === 'string' ? method : updated.cards[0]?.id || '')
      setAdding(false)
      setNotice('Tarjeta guardada. Ya puedes seleccionarla para pagar.')
    })
  }

  function pay() {
    if (!stripe || !selected) return
    void run(async () => {
      const data = await paymentRequest(id, 'confirm', { method: selected })
      if (data.actionSecret) {
        const action = await stripe.handleNextAction({ clientSecret: data.actionSecret })
        if (action.error) throw new Error(action.error.message || 'El banco no pudo verificar el pago.')
      } else if (!data.pending) {
        throw new Error('Comprueba el estado de la factura antes de volver a intentar.')
      }
      setSubmitted(true)
    })
  }

  function remove(method: string) {
    if (!window.confirm('¿Quitar esta tarjeta de tu cuenta?')) return
    void run(async () => {
      const updated = await paymentRequest(id, 'remove', { method })
      if (!Array.isArray(updated.cards)) throw new Error('Actualiza la factura para ver tus tarjetas.')
      onChange({ cents: payment.cents, cards: updated.cards })
      if (method === selected) setSelected(updated.cards[0]?.id || '')
      if (!updated.cards.length) setAdding(true)
    })
  }

  if (submitted) return <Confirmation />
  return <div className="box wallet">
    <h2>Tarjetas de mi cuenta</h2>
    {cards.map(card => <div className="wallet-row" key={card.id}>
      <label>
        <input type="radio" name="saved-card" checked={selected === card.id}
          onChange={() => setSelected(card.id)} disabled={busy} />
        <span><strong>{card.brand.toUpperCase()} •••• {card.last4}</strong>
          <small>Vence {String(card.month).padStart(2, '0')}/{card.year}</small></span>
      </label>
      <button type="button" className="sec" disabled={busy} onClick={() => remove(card.id)}
        aria-label={`Quitar tarjeta terminada en ${card.last4}`}>Quitar</button>
    </div>)}
    {error && <p className="err" role="alert">{error}</p>}
    {notice && <p className="good" role="status">{notice}</p>}
    {cards.length > 0 && <button type="button" disabled={busy || !stripe || !selected} onClick={pay}>
      {busy ? 'Procesando…' : 'Pagar con la tarjeta seleccionada'}
    </button>}
    {cards.length > 0 && <button type="button" disabled={busy} className="sec" onClick={() => setAdding(!adding)}>
      {adding ? 'Cerrar formulario' : 'Añadir tarjeta'}
    </button>}
    {adding && <form className="account-form buy" onSubmit={save}>
      <h3>Añadir tarjeta</h3>
      <label htmlFor="cardholder">Nombre del titular</label>
      <input id="cardholder" name="cardholder" autoComplete="cc-name" required maxLength={120} />
      <label htmlFor="postal">Código postal de facturación</label>
      <input id="postal" name="postal" autoComplete="postal-code" required maxLength={20} />
      <div className="wallet-card-input">
        <CardElement options={{ hidePostalCode: true, style: {
          base: { color: '#f2fbf5', iconColor: '#b9f383', fontSize: '16px', '::placeholder': { color: '#acc0b5' } },
          invalid: { color: '#ff9c91' },
        } }} />
      </div>
      <p className="mut">La tarjeta quedará guardada en tu cuenta para futuros pagos. Guardarla no cobra esta factura.</p>
      <button disabled={busy || !stripe || !elements}>{busy ? 'Procesando…' : 'Guardar tarjeta'}</button>
    </form>}
  </div>
}

export default function PayForm({ id, email }: { id: number; email: string }) {
  const [payment, setPayment] = useState<PaymentOptions>()
  const [oneTime, setOneTime] = useState(false)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function prepare() {
    setBusy(true)
    setError('')
    try {
      const data = await paymentRequest(id)
      if (data.pending) setPending(true)
      else if (data.actionSecret) {
        const stripe = await stripePromise
        if (!stripe) throw new Error('No pudimos conectar con Stripe.')
        const action = await stripe.handleNextAction({ clientSecret: data.actionSecret })
        if (action.error) throw new Error(action.error.message || 'El banco no pudo verificar el pago.')
        setPending(true)
      } else if (typeof data.cents === 'number' && Array.isArray(data.cards)) setPayment(data)
      else setError(data.error || 'No pudimos abrir el formulario de pago.')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No pudimos conectar con el servicio de pago.')
    } finally {
      setBusy(false)
    }
  }

  if (pending) return <Confirmation />
  if (!payment) return <>
    <button onClick={prepare} disabled={busy}>{busy ? 'Cargando…' : 'Abrir formulario de pago'}</button>
    {error && <p className="err" role="alert">{error}</p>}
  </>

  if (!oneTime) return <>
    <Elements stripe={stripePromise} options={{ locale: 'es' }}>
      <SavedCards id={id} email={email} payment={payment} onChange={setPayment} />
    </Elements>
    <button type="button" className="sec" onClick={() => setOneTime(true)}>Pagar sin guardar tarjeta</button>
  </>

  return <>
    <Elements stripe={stripePromise} options={{
      mode: 'payment',
      amount: payment.cents,
      currency: 'usd',
      paymentMethodTypes: ['card'],
      locale: 'es',
      appearance: { theme: 'night' },
    }}>
      <Payment id={id} email={email} />
    </Elements>
    <button type="button" className="sec" onClick={() => setOneTime(false)}>Volver a mis tarjetas</button>
  </>
}
