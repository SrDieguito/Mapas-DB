'use client'
import { useState } from 'react'
import { loadStripe } from '@stripe/stripe-js'
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js'
const sp = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PK!)
type C = { id: string; brand: string; last4: string; exp: string }
const post = (u: string, b: object) => fetch(u, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json())

function Form({ id, t, cards }: { id: number; t: string; cards: C[] }) {
  const stripe = useStripe(), els = useElements()
  const [sel, setSel] = useState(cards[0]?.id || ''), [add, setAdd] = useState(!cards.length)
  const [msg, setMsg] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const done = () => { setMsg('Pago enviado. Confirmando…'); setTimeout(() => location.reload(), 2500) }
  async function pay() {
    setBusy(true); setErr('')
    const r = await post('/api/invoices/pay', { id, t, pm: sel })
    r.error ? (setErr(r.error), setBusy(false)) : done()
  }
  async function saveCard() {
    if (!stripe || !els) return
    setBusy(true); setErr('')
    const { secret, error } = await post('/api/cards/setup', { id, t })
    if (error) { setErr(error); return setBusy(false) }
    const res = await stripe.confirmCardSetup(secret, { payment_method: { card: els.getElement(CardElement)! } })
    res.error ? (setErr(res.error.message || 'No se pudo guardar la tarjeta'), setBusy(false)) : location.reload()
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
      {msg && <p className="good" role="status">{msg}</p>}
      {add ? <button disabled={busy} onClick={saveCard}>Guardar tarjeta</button>
           : <button disabled={busy || !sel} onClick={pay}>Enviar pago</button>}
      {!!cards.length && <button className="sec" onClick={() => setAdd(!add)}>{add ? 'Usar una tarjeta guardada' : 'Añadir otra tarjeta'}</button>}
    </>
  )
}
export default function PayForm(p: { id: number; t: string; cards: C[] }) {
  return <Elements stripe={sp}><Form {...p} /></Elements>
}
