'use client'

import { useState, type FormEvent } from 'react'
import { loadStripe } from '@stripe/stripe-js'
import { AddressElement, Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js'

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PK!)

async function paymentRequest(id: number, token?: string) {
  const response = await fetch('/api/invoices/pay', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, token }),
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
      const data = await paymentRequest(id, result.confirmationToken.id)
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

export default function PayForm({ id, email }: { id: number; email: string }) {
  const [payment, setPayment] = useState<{ cents: number; customerSecret?: string }>()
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
      } else if (typeof data.cents === 'number') setPayment(data)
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

  return <Elements stripe={stripePromise} options={{
    mode: 'payment',
    amount: payment.cents,
    currency: 'usd',
    paymentMethodTypes: ['card'],
    customerSessionClientSecret: payment.customerSecret,
    locale: 'es',
    appearance: { theme: 'night' },
  }}>
    <Payment id={id} email={email} />
  </Elements>
}
