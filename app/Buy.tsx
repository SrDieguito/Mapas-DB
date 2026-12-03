'use client'
import { useState } from 'react'
export default function Buy({ productId }: { productId: number }) {
  const [email, setEmail] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  async function go() {
    setBusy(true); setErr('')
    const r = await fetch('/api/checkout', { method: 'POST', body: JSON.stringify({ productId, email }) }).then(r => r.json())
    r.url ? (location.href = r.url) : (setErr(r.error), setBusy(false))
  }
  return (
    <>
      <input type="email" placeholder="Tu correo" aria-label="Tu correo" value={email} onChange={e => setEmail(e.target.value)} />
      {err && <p className="err" role="alert">{err}</p>}
      <button disabled={busy || !email} onClick={go}>Comprar</button>
    </>
  )
}
