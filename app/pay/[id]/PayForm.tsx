'use client'
import { useMemo, useState } from 'react'
import { loadStripe } from '@stripe/stripe-js'
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js'
type C = { id: string; brand: string; last4: string; exp: string }
const post = (u: string, b: object) => fetch(u, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json())

type Props = { id: number; a: string; t: string; cards: C[] }

function Form({ id, a, t, cards }: Props) {
  const stripe = useStripe(), els = useElements()
  const [sel, setSel] = useState(cards[0]?.id || ''), [add, setAdd] = useState(!cards.length)
  const [msg, setMsg] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  async function pay() {
    if (!stripe) return
    setBusy(true); setErr('')
    try {
      const r = await post('/api/invoices/pay', { id, a, t, pm: sel })
      if (r.status === 'paid') {
        location.reload()
        return
      }
      if (r.status === 'requires_action') {
        const { error, paymentIntent } = await stripe.confirmCardPayment(r.client_secret, {}, { handleActions: true })
        if (error) setErr(error.message || 'No se pudo verificar la tarjeta.')
        else if (paymentIntent?.status === 'succeeded') location.reload()
        else setMsg('Stripe está procesando tu pago.')
        return
      }
      if (r.status === 'processing') {
        setMsg('Stripe está procesando tu pago.')
        return
      }
      setErr(r.error || 'No se pudo confirmar el pago.')
    } catch {
      setMsg('No pudimos consultar el resultado del pago.')
    } finally {
      setBusy(false)
    }
  }
  async function saveCard() {
    const card = els?.getElement(CardElement)
    if (!stripe || !card) return
    setBusy(true); setErr('')
    try {
      const { secret, error } = await post('/api/cards/setup', { id, a, t })
      if (error) { setErr(error); return }
      const res = await stripe.confirmCardSetup(secret, { payment_method: { card } })
      if (res.error) setErr(res.error.message || 'No se pudo guardar la tarjeta')
      else location.reload()
    } catch {
      setErr('No se pudo guardar la tarjeta')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="box">
        {cards.map(c => (
          <label key={c.id} className="card">
            <input type="radio" name="pm" checked={sel === c.id} onChange={() => setSel(c.id)} />
            {c.brand.toUpperCase()}-{c.last4}<small>{c.exp}</small>
          </label>
        ))}
        {add && <div style={{ padding: '12px 0' }}><CardElement options={{ style: { base: { color: '#e8eef5', fontSize: '16px' } } }} /></div>}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      {msg && <>
        <p role="status">{msg}</p>
        <button onClick={() => location.reload()}>Consultar estado</button>
      </>}
      {!msg && <>
        {add ? <button disabled={busy} onClick={saveCard}>Guardar tarjeta</button>
             : <button disabled={busy || !sel || !stripe} onClick={pay}>{busy ? 'Enviando pago…' : 'Enviar pago'}</button>}
        {!!cards.length && <button className="sec" disabled={busy} onClick={() => setAdd(!add)}>{add ? 'Usar una tarjeta guardada' : 'Añadir otra tarjeta'}</button>}
      </>}
    </>
  )
}
export default function PayForm({ pk, ...props }: Props & { pk: string }) {
  const stripe = useMemo(() => loadStripe(pk), [pk])
  return <Elements key={pk} stripe={stripe}><Form {...props} /></Elements>
}
