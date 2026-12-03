// node --env-file=.env.local scripts/upload.mjs
// Sube a Supabase Storage (bucket privado) todo lo que haya en files/. Se puede repetir: reemplaza los archivos.
import { readdir, readFile } from 'fs/promises'
const base = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_KEY, bucket = process.env.SUPABASE_BUCKET || 'files'
if (!base || !key) { console.error('Faltan SUPABASE_URL y SUPABASE_SERVICE_KEY en .env.local'); process.exit(1) }
const h = key.startsWith('eyJ') ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key }
const mk = await fetch(`${base}/storage/v1/bucket`, { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: bucket, name: bucket, public: false }) })
if (mk.ok) console.log(`Bucket privado "${bucket}" creado.`)
else { const t = await mk.text(); if (!/already exists|Duplicate/i.test(t)) { console.error('No se pudo crear el bucket:', mk.status, t); process.exit(1) } }
for (const f of await readdir('files')) {
  if (f === 'LEEME.txt') continue
  const r = await fetch(`${base}/storage/v1/object/${bucket}/${encodeURIComponent(f)}`, {
    method: 'POST', headers: { ...h, 'x-upsert': 'true', 'Content-Type': 'application/octet-stream' }, body: await readFile(`files/${f}`) })
  console.log(r.ok ? `Subido: ${f}` : `ERROR ${f}: ${r.status} ${await r.text()}`)
}
