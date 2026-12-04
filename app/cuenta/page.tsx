import { sql } from '@/lib/db'
import { stripe, sign } from '@/lib/stripe'
import { account } from '@/lib/auth'
import { contactHref } from '@/lib/site'
import { Auth, Logout } from './Auth'
export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mi cuenta' }
export default async function Page({ searchParams }: { searchParams: { next?: string } }) {
  const a = await account()
  const next = /^\/(?!\/)/.test(searchParams.next || '') ? searchParams.next! : '/cuenta'
  if (!a) return <main><Auth next={next} /></main>
  const inv = await sql`select id, title, cents, status, created_at from invoices where account_id = ${a.id} order by id desc limit 100`
  const cards = a.customer ? (await stripe.paymentMethods.list({ customer: a.customer, type: 'card' })).data : []
  return (
    <main>
      <h1>Mi cuenta</h1>
      <p className="mut">{a.email}</p>
      <h2>Mis compras</h2>
      {!inv.length ? <p className="mut">Aún no hay compras. Inicia sesión antes de comprar para que aparezcan aquí.</p> : (
        <div className="rows">
          {inv.map((i: any) => (
            <div key={i.id}>
              <span>{i.title} <small className="mut">{new Date(i.created_at).toLocaleDateString('es')}</small></span>
              <span>${(i.cents / 100).toFixed(2)}</span>
              <a href={`/pay/${i.id}?t=${sign(i.id)}`}>{i.status === 'paid' ? 'Descargar' : 'Pagar'}</a>
            </div>
          ))}
        </div>
      )}
      <h2>Mis tarjetas</h2>
      {!cards.length ? <p className="mut">Se guardan al pagar con tu sesión iniciada y las verás aquí.</p> : (
        <div className="rows">{cards.map(c => <div key={c.id}><span>{c.card!.brand.toUpperCase()}-{c.card!.last4}</span><span className="mut">{String(c.card!.exp_month).padStart(2, '0')}/{c.card!.exp_year}</span></div>)}</div>
      )}
      <h2>Soporte</h2>
      {contactHref ? <a className="btn" href={contactHref}>Contactar</a> : <p className="mut">Muy pronto podrás abrir tickets desde aquí.</p>}
      <p style={{ marginTop: 40 }}><Logout /></p>
    </main>
  )
}
