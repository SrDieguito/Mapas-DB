import { NextResponse } from 'next/server'
import path from 'path'
import { sql, invoice } from '@/lib/db'
import { valid } from '@/lib/stripe'
import { deliver } from '@/lib/storage'

export const runtime = 'nodejs'

export async function GET(r: Request) {
  const q = new URL(r.url).searchParams
  const id = Number(q.get('id')), acc = q.get('a') || ''
  if (!valid(acc, id, q.get('t'))) return NextResponse.json({ error: 'Enlace no válido' }, { status: 403 })
  const inv = await invoice(id, acc)
  if (!inv || inv.status !== 'paid' || !inv.product_id) return NextResponse.json({ error: 'Pago pendiente' }, { status: 402 })
  const [p] = await sql<{ file: string }[]>`select file from products where id = ${inv.product_id}`
  const d = p && await deliver(p.file)
  if (!d) return NextResponse.json({ error: 'Archivo no disponible' }, { status: 404 })
  if ('redirect' in d) return NextResponse.redirect(d.redirect, 302)
  if ('tooLarge' in d) return NextResponse.json({ error: 'El archivo supera el límite local de 4 MB' }, { status: 413 })

  const name = path.basename(p.file).replace(/[\r\n]/g, '')
  const encoded = encodeURIComponent(name).replace(/['()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
  return new NextResponse(new Uint8Array(d.body), {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${encoded}"; filename*=UTF-8''${encoded}`,
    },
  })
}
