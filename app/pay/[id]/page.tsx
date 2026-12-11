import { ACCOUNT, creds } from '@/lib/accounts'
import { stripeFor, valid } from '@/lib/stripe'
import { customerOf, invoice } from '@/lib/db'
import { downloadPath } from '@/lib/mail'
import PayForm from './PayForm'
export const dynamic = 'force-dynamic'
export default async function Page({ params, searchParams }: { params: { id: string }; searchParams: { a?: string | string[]; t?: string | string[] } }) {
  const id = Number(params.id)
  const { a, t } = searchParams
  if (a !== ACCOUNT || typeof t !== 'string' || !valid(a, id, t))
    return <main><h1>Enlace no válido</h1><p className="mut">Pide que te reenvíen la factura.</p></main>
  const inv = await invoice(id, a)
  if (!inv) return <main><h1>Enlace no válido</h1><p className="mut">Pide que te reenvíen la factura.</p></main>
  const customer = inv.status === 'pending' ? await customerOf(inv.user_id, a) : null
  const cards = customer
    ? (await stripeFor(a).paymentMethods.list({ customer: customer.customer, type: 'card' })).data.map(p => ({
        id: p.id, brand: p.card!.brand, last4: p.card!.last4,
        exp: `${String(p.card!.exp_month).padStart(2, '0')}/${p.card!.exp_year}` }))
    : []
  return (
    <main>
      <h1>Factura #{inv.id}</h1>
      <p className="mut">{inv.title}</p>
      <div className="box total"><span>{inv.status === 'paid' ? 'Total pagado' : 'Total a pagar'}</span><span>${(inv.cents / 100).toFixed(2)} USD</span></div>
      {inv.status === 'paid'
        ? <>
            <h2 className="good">Pago exitoso</h2>
            {inv.product_id && <a className="dl" href={downloadPath(a, id, t)}>Descargar archivo</a>}
          </>
        : inv.status === 'pending'
          ? <PayForm id={id} a={a} t={t} pk={creds().pk} cards={cards} />
          : <p className="err">Esta factura no admite pago en este momento.</p>}
    </main>
  )
}
