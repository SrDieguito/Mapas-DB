// node --env-file=.env.local scripts/seed.mjs
// Crea las tablas (y la columna category) y añade productos de EJEMPLO. Cambia nombres, precios y archivos por los tuyos.
// Cada "file" debe existir en el almacenamiento (Supabase) con ese nombre exacto. La donación usa cents 0 y file vacío.
import postgres from 'postgres'
import { readFileSync } from 'fs'
const url = process.env.DATABASE_URL
if (!url) { console.error('Falta DATABASE_URL en .env.local'); process.exit(1) }
const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {}, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : 'require' })
await sql.unsafe(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
const M = 'Mapas de minijuegos', L = 'Lobbies', N = 'Minimapas'
const items = [
  ['Skywars Islas Flotantes', 'Mapa de Skywars con islas conectadas por el vacío.', 500, 'skywars-islas.zip', M],
  ['Skywars Castillos', 'Mapa de Skywars con castillos y cofres repartidos.', 500, 'skywars-castillos.zip', M],
  ['Bedwars Cuatro Equipos', 'Mapa de Bedwars para cuatro equipos.', 500, 'bedwars-cuatro.zip', M],
  ['Bedwars Dúos', 'Mapa de Bedwars para equipos de dos.', 500, 'bedwars-duos.zip', M],
  ['Lobby Espacial', 'Lobby con temática espacial, listo para tu servidor.', 2000, 'lobby-espacial.zip', L],
  ['Lobby Medieval', 'Lobby con temática medieval.', 2000, 'lobby-medieval.zip', L],
  ['Lobby Ciudad Neón', 'Lobby de ciudad nocturna con luces de neón.', 2000, 'lobby-neon.zip', L],
  ['Minimapa Isla', 'Minimapa de una isla para tu spawn o eventos.', 300, 'minimapa-isla.zip', N],
  ['Minimapa Aldea', 'Minimapa de una aldea para tu spawn o eventos.', 300, 'minimapa-aldea.zip', N],
  ['Apoya el proyecto', 'Aportación voluntaria para seguir creando mapas. Tú eliges el monto.', 0, '', 'Apoyo'],
]
for (const [name, descr, cents, file, category] of items)
  await sql`insert into products(name, descr, cents, file, category)
            select ${name}, ${descr}, ${cents}, ${file}, ${category} where not exists (select 1 from products where name = ${name})`
console.log('Tablas listas y productos creados.')
await sql.end()
