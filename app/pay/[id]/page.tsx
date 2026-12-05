import Link from 'next/link'
import { sign, valid } from '@/lib/stripe'
import { invoice } from '@/lib/db'
import { getUser } from '@/lib/session'
import PayForm from './PayForm'
export const dynamic = 'force-dynamic'
export default async function Page({ params, searchParams }: { params: { id: string }; searchParams: { t?: string } }) {
  const id = Number(params.id)
  const user = await getUser()
  const signed = typeof searchParams.t === 'string' && valid(id, searchParams.t)
  const inv = user || signed ? await invoice(id) : null
  if (!inv || (!signed && user?.id !== inv.user_id))
    return <main><h1>Factura no disponible</h1><Link href="/cuenta">Ir a mi cuenta</Link></main>
  return (
    <main>
      <h1>Factura #{inv.account_number}</h1>
      <p className="mut">{inv.title}</p>
      <div className="box total"><span>{inv.status === 'paid' ? 'Total pagado' : 'Total a pagar'}</span><span>${(inv.cents / 100).toFixed(2)} USD</span></div>
      {inv.status === 'paid'
        ? <>
            <p className="good">Pago recibido.</p>
            {inv.product_id && <a className="dl" href={`/api/download?id=${id}&t=${sign(id)}`}>Descargar archivo</a>}
          </>
        : inv.expired
          ? <div className="box">
              <p>Esta factura venció. Vuelve al catálogo para generar otra.</p>
              <Link className="btn" href="/#catalogo">Volver al catálogo</Link>
            </div>
        : user?.id === inv.user_id
          ? <PayForm id={id} email={user.email} />
          : <div className="box">
              <p>Inicia sesión con el correo de la factura para continuar al pago.</p>
              <Link className="btn" href={`/cuenta?next=/pay/${id}`}>Iniciar sesión</Link>
            </div>}
    </main>
  )
}
