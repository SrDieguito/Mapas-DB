'use client'
import { useState } from 'react'
export default function Buy({ productId, variable = false, accountEmail }: {
  productId: number; variable?: boolean; accountEmail?: string
}) {
  const [email, setEmail] = useState(accountEmail || ''), [amount, setAmount] = useState('5'), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  async function go() {
    setBusy(true)
    setErr('')
    try {
      const r = await fetch('/api/checkout', { method: 'POST', body: JSON.stringify({ productId, email, amount }) }).then(r => r.json())
      if (r.url) location.href = r.url
      else setErr(r.error || 'No pudimos crear la factura.')
    } catch {
      setErr('No pudimos conectar con el servicio de compra. Intenta de nuevo.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="buy">
      {variable && <input type="number" min="1" max="500" step="1" value={amount} onChange={e => setAmount(e.target.value)} aria-label="Monto en USD" />}
      <input type="email" placeholder="Tu correo" aria-label="Tu correo" value={email} onChange={e => setEmail(e.target.value)} />
      {err && <p className="err" role="alert">{err}</p>}
      <button disabled={busy || !email} onClick={go}>Continuar al pago</button>
    </div>
  )
}
