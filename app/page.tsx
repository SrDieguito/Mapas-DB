import { sql } from '@/lib/db'
import Image from 'next/image'
import { contactHref } from '@/lib/site'
import { getUser } from '@/lib/session'
import { Terrain } from './Terrain'
import Buy from './Buy'
import Recover from './Recover'
export const dynamic = 'force-dynamic'
const ORDER = ['Mapas de minijuegos', 'Lobbies', 'Minimapas', 'Apoyo']
const rank = (c: string) => (ORDER.includes(c) ? ORDER.indexOf(c) : 99)
const covers = new Set(['skywars-islas', 'skywars-castillos', 'bedwars-cuatro', 'bedwars-duos',
  'lobby-espacial', 'lobby-medieval', 'lobby-neon', 'minimapa-isla', 'minimapa-aldea'])
export default async function Home() {
  const items = await sql`select * from products order by id`
  const user = await getUser()
  const groups: Record<string, any[]> = {}
  for (const p of items) (groups[p.category || 'Otros'] ||= []).push(p)
  const cats = Object.keys(groups).sort((a, b) => rank(a) - rank(b))
  return (
    <>
      <section className="hero">
        <div className="in">
          <div>
            <h1>Mapas de Minecraft listos para jugar</h1>
            <p className="lead">Minijuegos, lobbies y minimapas. Pagas con tarjeta y descargas al instante.</p>
            <a className="btn" href="#catalogo">Ver catálogo</a>
          </div>
          <div className="hero-cover">
            <Image src="/mapas/skywars-islas.jpg" alt="" fill sizes="(max-width: 720px) 100vw, 50vw" priority />
          </div>
        </div>
      </section>
      <main className="wide" id="catalogo">
        {!!items.length && <p className="mut">Las portadas son ilustraciones de los mapas.</p>}
        {!items.length && <p className="mut">Aún no hay productos.</p>}
        {cats.map(c => (
          <section key={c}>
            <h2>{c}</h2>
            <div className="grid">
              {groups[c].map(p => {
                const cover = String(p.file).replace(/\.zip$/i, '')
                return (
                <article className="tile" key={p.id}>
                  <div className="th">{covers.has(cover)
                    ? <Image src={`/mapas/${cover}.jpg`} alt="" fill sizes="(max-width: 560px) 100vw, (max-width: 850px) 50vw, 33vw" />
                    : <Terrain seed={p.id} />}</div>
                  <div className="tile-content">
                    <div className="row"><h3>{p.name}</h3><span>{p.cents ? `$${(p.cents / 100).toFixed(2)}` : 'Tú eliges'}</span></div>
                    <p className="mut">{p.descr}</p>
                    <details><summary>{p.cents ? 'Comprar' : 'Apoyar'}</summary><Buy productId={p.id} variable={p.cents === 0} accountEmail={user?.email} /></details>
                  </div>
                </article>
              )})}
            </div>
          </section>
        ))}
        <section className="custom">
          <h2>Build a medida</h2>
          <p className="mut">¿Tienes una idea concreta? Cuéntanos qué necesitas y te damos precio y plazo.</p>
          {contactHref && <a className="btn" href={contactHref}>Pedir una build</a>}
        </section>
        <Recover />
      </main>
    </>
  )
}
