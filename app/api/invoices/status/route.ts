import { NextResponse } from 'next/server'
import { valid } from '@/lib/stripe'
import { invoice } from '@/lib/db'
export async function GET(r: Request) {
  const q = new URL(r.url).searchParams, id = Number(q.get('id'))
  if (!valid(id, q.get('t') || '')) return NextResponse.json({ error: 'Enlace no válido' }, { status: 403 })
  return NextResponse.json({ paid: (await invoice(id))?.status === 'paid' })
}
