import Link from 'next/link'
import { sql } from '@/lib/db'
import { getUser } from '@/lib/session'
import { login, logout, register, requestRegistration, requestReset, resetPassword } from './actions'

export const metadata = { title: 'Mi cuenta', referrer: 'no-referrer' as const }

export default async function Account({ searchParams }: {
  searchParams: { token?: string; estado?: string; next?: string; modo?: string }
}) {
  const { modo, estado, token } = searchParams
  const next = typeof searchParams.next === 'string' ? searchParams.next : ''
  const modeLink = (mode: string) => '/cuenta?' + new URLSearchParams({ modo: mode, next })

  const user = await getUser()
  const activating = modo === 'activar' && typeof token === 'string'
  const registering = modo === 'registro'
  const recovering = modo === 'recuperar'
  const enteringCode = modo === 'codigo'
  if (!user || activating || registering || recovering || enteringCode) {
    const title = activating ? 'Crea tu contraseña' : registering ? 'Crear cuenta' :
      recovering || enteringCode ? 'Recuperar contraseña' : 'Iniciar sesión'
    const action = activating ? register : registering ? requestRegistration :
      recovering ? requestReset : enteringCode ? resetPassword : login
    const newPassword = activating || enteringCode
    const showPassword = newPassword || (!registering && !recovering)
    const button = activating ? 'Crear contraseña' : registering ? 'Enviar enlace de verificación' :
      recovering ? 'Enviar código' : enteringCode ? 'Cambiar contraseña' : 'Iniciar sesión'
    const errors: Record<string, string> = {
      credenciales: 'El correo o la contraseña son incorrectos.',
      caducado: 'El enlace ya no es válido. Solicita uno nuevo o inicia sesión.',
      codigo: 'El código es incorrecto, caducó o agotó sus intentos. Puedes solicitar otro.',
      correo: 'Revisa tu dirección de correo.',
      contrasena: 'Usa entre 12 y 128 caracteres para la contraseña.',
      error: 'El envío de correo no está disponible en este momento.',
      limite: 'Demasiados intentos. Prueba más tarde.',
    }
    return (
      <main><h1>{title}</h1>
        {estado === 'enviado' && <p role="status">{enteringCode
          ? 'Si el correo tiene una cuenta, recibirás un código de 6 dígitos. Caduca en 10 minutos.'
          : 'Revisa tu correo para confirmar la cuenta. Si ya la creaste, inicia sesión o recupera tu contraseña.'}</p>}
        {estado === 'creada' && <p role="status">Contraseña creada. Ya puedes iniciar sesión.</p>}
        {estado === 'actualizada' && <p role="status">Contraseña actualizada. Inicia sesión con la nueva.</p>}
        {estado && Object.hasOwn(errors, estado) && <p role="alert">{errors[estado]}</p>}
        <form className="box account-form" action={action}>
          <input type="hidden" name="next" value={next} />
          {activating ? <input type="hidden" name="token" value={token} /> : <>
            <label htmlFor="account-email">Correo electrónico</label>
            <input id="account-email" type="email" name="email" autoComplete={newPassword || recovering || registering ? 'email' : 'username'} required maxLength={254} />
          </>}
          {enteringCode && <>
            <label htmlFor="account-code">Código de 6 dígitos</label>
            <input id="account-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
          </>}
          {showPassword && <>
            <label htmlFor="account-password">{newPassword ? 'Nueva contraseña' : 'Contraseña'}</label>
            <input id="account-password" type="password" name="password" autoComplete={newPassword ? 'new-password' : 'current-password'}
              minLength={newPassword ? 12 : undefined} maxLength={128} required />
            {newPassword && <small>Al menos 12 caracteres.</small>}
          </>}
          <button>{button}</button>
        </form>
        {activating || registering || recovering || enteringCode
          ? <p><Link href={modeLink('acceso')}>Volver al inicio de sesión</Link>
            {enteringCode && <> · <Link href={modeLink('recuperar')}>Solicitar otro código</Link></>}</p>
          : <p><Link href={modeLink('registro')}>Crear cuenta</Link> · <Link href={modeLink('recuperar')}>Olvidé mi contraseña</Link></p>}
      </main>
    )
  }

  const invoices = await sql`
    select id, title, cents, status from invoices where user_id = ${user.id} order by id desc`
  return (
    <main><h1>Mi cuenta</h1>
      <p>{user.email}</p>
      <form action={logout}><button className="sec">Cerrar sesión</button></form>
      <h2>Mis facturas</h2>
      {invoices.length === 0 && <p>Aún no tienes facturas.</p>}
      {invoices.map(inv => (
        <div className="box" key={inv.id}>
          <Link href={`/pay/${inv.id}`}>{inv.title || `Factura #${inv.id}`}</Link>
          <p>${'$'}{(inv.cents / 100).toFixed(2)} USD · {inv.status === 'paid' ? 'Pagada' : 'Pendiente'}</p>
        </div>
      ))}
    </main>
  )
}
