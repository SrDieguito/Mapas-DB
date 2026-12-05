'use client'
import { useState } from 'react'
import { loadStripe } from '@stripe/stripe-js'
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js'
const sp = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PK!)
type C = { id: string; brand: string; last4: string; exp: string }

function Form({ id, t, cards, canSave }: { id: number; t: string; cards: C[]; canSave: boolean }) {
  const stripe = useStripe(), els = useElements()
  const [sel, setSel] = useState(cards[0]?.id || ''), [add, setAdd] = useState(!cards.length), [save, setSave] = useState(true)
  const [msg, setMsg] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  async function wait() {
    setMsg('Pago recibido. Confirmando…')
    for (let i = 0; i < 25; i++) {
      await new Promise(r => setTimeout(r, 2000))
      const s = await fetch(`/api/invoices/status?id=${id}&t=${t}`).then(r => r.json()).catch(() => ({}))
      if (s.paid) return location.reload()
    }
    setMsg('Tu pago fue recibido. La descarga aparecerá en unos minutos: recarga la página.')
  }
  async function pay() {
    if (!stripe || !els) return
    setBusy(true); setErr('')
    const r = await fetch('/api/invoices/intent', { method: 'POST', body: JSON.stringify({ id, t, pm: add ? '' : sel, save: add && canSave && save }) }).then(r => r.json())
    if (r.error) { setErr(r.error); return setBusy(false) }
    const res = add
      ? await stripe.confirmCardPayment(r.secret, { payment_method: { card: els.getElement(CardElement)! } })
      : await stripe.confirmCardPayment(r.secret)
    if (res.error) { setErr(res.error.message || 'No se pudo completar el pago'); return setBusy(false) }
    wait()
  }
  return (
    <>
      <div className="box">
        {!add && cards.map(c => (
          <label key={c.id} className="card">
            <input type="radio" name="pm" checked={sel === c.id} onChange={() => setSel(c.id)} />
            {c.brand.toUpperCase()}-{c.last4}<small>{c.exp}</small>
          </label>
        ))}
        {add && <div style={{ padding: '12px 0' }}><CardElement options={{ style: { base: { color: '#fff', fontSize: '16px' } } }} /></div>}
        {add && canSave && <label className="card"><input type="checkbox" checked={save} onChange={e => setSave(e.target.checked)} />Guardar esta tarjeta para próximas compras</label>}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      {msg && <p className="good" role="status">{msg}</p>}
      <button disabled={busy || (!add && !sel)} onClick={pay}>Pagar</button>
      {!!cards.length && !busy && <button className="sec" onClick={() => setAdd(!add)}>{add ? 'Usar una tarjeta guardada' : 'Usar otra tarjeta'}</button>}
    </>
  )
}
export default function PayForm(p: { id: number; t: string; cards: C[]; canSave: boolean }) {
  return <Elements stripe={sp}><Form {...p} /></Elements>
}
