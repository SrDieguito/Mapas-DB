import { sql } from '@/lib/db'
import Buy from './Buy'
import Recover from './Recover'
export const dynamic = 'force-dynamic'
export default async function Home() {
  const items = await sql`select * from products order by id`
  return (
    <main>
      <h1>Recursos para servidores de Minecraft</h1>
      <p className="mut">Descarga inmediata después del pago.</p>
      {!items.length && <p className="mut">Aún no hay productos. Ejecuta el script de siembra.</p>}
      {items.map(p => (
        <section className="box" key={p.id}>
          <div className="total"><span>{p.name}</span><span>${(p.cents / 100).toFixed(2)}</span></div>
          <p className="mut">{p.descr}</p>
          <Buy productId={p.id} />
        </section>
      ))}
      <Recover />
    </main>
  )
}
