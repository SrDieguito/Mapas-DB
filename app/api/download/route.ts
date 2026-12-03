import { NextResponse } from 'next/server'
import path from 'path'
import { sql, invoice } from '@/lib/db'
import { valid } from '@/lib/stripe'
import { deliver } from '@/lib/storage'
export async function GET(r: Request) {
  const q = new URL(r.url).searchParams, id = Number(q.get('id'))
  if (!valid(id, q.get('t') || '')) return NextResponse.json({ error: 'Enlace no válido' }, { status: 403 })
  const inv = await invoice(id)
  if (!inv || inv.status !== 'paid' || !inv.product_id) return NextResponse.json({ error: 'Pago pendiente' }, { status: 402 })
  const [p] = await sql`select file from products where id = ${inv.product_id}`
  const d = p && (await deliver(p.file))
  if (!d) return NextResponse.json({ error: 'Archivo no disponible' }, { status: 404 })
  if ('redirect' in d) return NextResponse.redirect(d.redirect, 302)
  const name = path.basename(p.file)
  return new NextResponse(new Uint8Array(d.body), { headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${name}"` } })
}
