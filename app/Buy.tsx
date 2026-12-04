'use client'
import { useState } from 'react'
export default function Buy({ productId, variable = false, loggedIn = false }: { productId: number; variable?: boolean; loggedIn?: boolean }) {
  const [email, setEmail] = useState(''), [amount, setAmount] = useState('5'), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  async function go() {
    setBusy(true); setErr('')
    const r = await fetch('/api/checkout', { method: 'POST', body: JSON.stringify({ productId, email, amount }) }).then(r => r.json())
    r.url ? (location.href = r.url) : (setErr(r.error), setBusy(false))
  }
  return (
    <div className="buy">
      {variable && <input type="number" min="1" max="500" step="1" value={amount} onChange={e => setAmount(e.target.value)} aria-label="Monto en USD" />}
      {!loggedIn && <input type="email" placeholder="Tu correo" aria-label="Tu correo" value={email} onChange={e => setEmail(e.target.value)} />}
      {err && <p className="err" role="alert">{err}</p>}
      <button disabled={busy || (!loggedIn && !email)} onClick={go}>Continuar al pago</button>
    </div>
  )
}
