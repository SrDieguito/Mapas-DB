'use client'

import { useState, type FormEvent } from 'react'
import { loadStripe } from '@stripe/stripe-js'
import { AddressElement, Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js'

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PK!)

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
      const result = await stripe.confirmPayment({
        elements,
        confirmParams: { return_url: new URL(`/pay/${id}`, location.origin).href },
        redirect: 'if_required',
      })
      if (result.error) {
        setError(result.error.message || 'No se pudo completar el pago.')
        return
      }
      setSubmitted(true)
    } catch {
      setError('Se interrumpió la conexión. Comprueba el estado de la factura antes de volver a intentar.')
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

export default function PayForm({ id, email }: { id: number; email: string }) {
  const [payment, setPayment] = useState<{ secret: string; customerSecret: string }>()
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function prepare() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/invoices/pay', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }),
      })
      const data = await response.json()
      if (response.ok && data.pending) setPending(true)
      else if (response.ok && data.secret && data.customerSecret) setPayment(data)
      else setError(data.error || 'No pudimos abrir el formulario de pago.')
    } catch {
      setError('No pudimos conectar con el servicio de pago. Intenta de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  if (pending) return <Confirmation />
  if (!payment) return <>
    <button onClick={prepare} disabled={busy}>{busy ? 'Cargando…' : 'Abrir formulario de pago'}</button>
    {error && <p className="err" role="alert">{error}</p>}
  </>

  return <Elements stripe={stripePromise} options={{
    clientSecret: payment.secret,
    customerSessionClientSecret: payment.customerSecret,
    locale: 'es',
    appearance: { theme: 'night' },
  }}>
    <Payment id={id} email={email} />
  </Elements>
}
