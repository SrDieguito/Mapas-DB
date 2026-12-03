// node --env-file=.env.local scripts/seed.mjs
// Crea las tablas y añade los productos de EJEMPLO (cambia nombres, precios y archivos por los tuyos).
// Cada "file" debe existir en el almacenamiento (Supabase) o, en local, en la carpeta files/.
import postgres from 'postgres'
import { readFileSync } from 'fs'
const url = process.env.DATABASE_URL
if (!url) { console.error('Falta DATABASE_URL en .env.local'); process.exit(1) }
const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {}, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : 'require' })
await sql.unsafe(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
const items = [
  ['Pack de logos y banners', 'Plantillas editables para tu servidor.', 500, 'logos-banners.zip'],
  ['Configuración de plugins lista', 'Configs ya ajustadas para un servidor survival.', 800, 'plugins-config.zip'],
  ['Mapa de spawn', 'Spawn construido por mí, listo para usar.', 1000, 'spawn.zip'],
]
for (const [name, descr, cents, file] of items)
  await sql`insert into products(name, descr, cents, file)
            select ${name}, ${descr}, ${cents}, ${file} where not exists (select 1 from products where name = ${name})`
console.log('Tablas listas y productos creados.')
await sql.end()
