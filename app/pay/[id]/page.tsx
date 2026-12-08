import { stripe, valid } from '@/lib/stripe'
import { invoice } from '@/lib/db'
import PayForm from './PayForm'
export const dynamic = 'force-dynamic'
export default async function Page({ params, searchParams }: { params: { id: string }; searchParams: { t: string } }) {
  const id = Number(params.id)
  const inv = valid(id, searchParams.t) ? await invoice(id) : null
  if (!inv) return <main><h1>Enlace no válido</h1><p className="mut">Pide que te reenvíen la factura.</p></main>
  const cards = inv.status === 'pending' && inv.customer
    ? (await stripe.paymentMethods.list({ customer: inv.customer, type: 'card' })).data.map(p => ({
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
            {inv.product_id && <a className="dl" href={`/api/download?id=${id}&t=${searchParams.t}`}>Descargar archivo</a>}
          </>
        : <PayForm id={id} t={searchParams.t} cards={cards} />}
    </main>
  )
}
