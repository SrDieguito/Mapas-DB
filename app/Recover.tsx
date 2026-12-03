'use client'
import { useState } from 'react'
export default function Recover() {
  const [email, setEmail] = useState(''), [msg, setMsg] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  async function go() {
    setBusy(true); setErr(''); setMsg('')
    const r = await fetch('/api/recover', { method: 'POST', body: JSON.stringify({ email }) }).then(r => r.json())
    r.error ? setErr(r.error) : setMsg('Si hay facturas con ese correo, te enviamos los enlaces.')
    setBusy(false)
  }
  return (
    <section className="box">
      <div className="total"><span>¿Perdiste tu enlace?</span></div>
      <p className="mut">Te reenviamos por correo tus facturas y descargas.</p>
      <input type="email" placeholder="Tu correo" aria-label="Correo para recuperar enlaces" value={email} onChange={e => setEmail(e.target.value)} />
      {err && <p className="err" role="alert">{err}</p>}
      {msg && <p className="good" role="status">{msg}</p>}
      <button className="sec" disabled={busy || !email} onClick={go}>Reenviar enlaces</button>
    </section>
  )
}
