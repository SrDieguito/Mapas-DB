'use client'
import { useState } from 'react'
const call = (b: object) => fetch('/api/auth', { method: 'POST', body: JSON.stringify(b) }).then(r => r.json())
export function Auth({ next }: { next: string }) {
  const [mode, setMode] = useState<'login' | 'register'>('login'), [email, setEmail] = useState(''), [pw, setPw] = useState('')
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  async function go() {
    setBusy(true); setErr('')
    const r = await call({ action: mode, email, password: pw })
    r.ok ? (location.href = next) : (setErr(r.error || 'Error'), setBusy(false))
  }
  const reg = mode === 'register'
  return (
    <div className="box">
      <h1>{reg ? 'Crear cuenta' : 'Iniciar sesión'}</h1>
      <input type="email" placeholder="Correo" aria-label="Correo" value={email} onChange={e => setEmail(e.target.value)} />
      <input type="password" placeholder="Contraseña (mínimo 8)" aria-label="Contraseña" value={pw} onChange={e => setPw(e.target.value)} />
      {reg && <p className="mut">Por ahora no podemos recuperar contraseñas por correo. Guárdala bien.</p>}
      {err && <p className="err" role="alert">{err}</p>}
      <button disabled={busy || !email || !pw} onClick={go}>{reg ? 'Crear cuenta' : 'Entrar'}</button>
      <button className="sec" onClick={() => { setMode(reg ? 'login' : 'register'); setErr('') }}>{reg ? 'Ya tengo cuenta' : 'Crear una cuenta'}</button>
    </div>
  )
}
export function Logout() {
  return <button className="sec" onClick={async () => { await call({ action: 'logout' }); location.href = '/' }}>Cerrar sesión</button>
}
