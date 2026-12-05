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
    select id, account_number, title, cents, status, paid_at, created_at,
      expires_at <= now() and status = 'pending' as expired
    from invoices where user_id = ${user.id} order by account_number desc`
  const purchases = invoices.filter(inv => inv.status === 'paid')
  const unpaid = invoices.filter(inv => inv.status !== 'paid')
  const date = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'America/Guayaquil' })
  return (
    <main className="account-dashboard"><h1>Mi cuenta</h1>
      <div className="profile box">
        <span className="avatar" aria-hidden="true">{user.email[0].toUpperCase()}</span>
        <div><small>Correo de la cuenta</small><p>{user.email}</p></div>
        <form action={logout}><button className="sec">Cerrar sesión</button></form>
      </div>
      <section aria-labelledby="history">
        <h2 id="history">Historial de compras</h2>
        {!purchases.length && <p className="mut">Tus compras pagadas aparecerán aquí.</p>}
        {purchases.map(inv => (
          <Link className="invoice-row" href={`/pay/${inv.id}`} key={inv.id}>
            <span><strong>{inv.title || 'Factura'}</strong><small>Factura #{inv.account_number}
              {inv.paid_at && ` · ${date.format(inv.paid_at)}`}</small></span>
            <span><strong>${'$'}{(inv.cents / 100).toFixed(2)} USD</strong><small className="good">Pagada</small></span>
          </Link>
        ))}
      </section>
      <section aria-labelledby="invoices">
        <h2 id="invoices">Facturas pendientes y vencidas</h2>
        {!unpaid.length && <p className="mut">No tienes facturas pendientes.</p>}
        {unpaid.map(inv => (
          <Link className="invoice-row" href={`/pay/${inv.id}`} key={inv.id}>
            <span><strong>{inv.title || 'Factura'}</strong><small>Factura #{inv.account_number}
              {inv.created_at && ` · ${date.format(inv.created_at)}`}</small></span>
            <span><strong>${'$'}{(inv.cents / 100).toFixed(2)} USD</strong><small className={inv.expired ? 'err' : 'pending'}>
              {inv.expired ? 'Vencida' : 'Pendiente'}</small></span>
          </Link>
        ))}
      </section>
    </main>
  )
}
