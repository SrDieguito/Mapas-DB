import { NextResponse } from 'next/server'
import { ACCOUNT } from '@/lib/accounts'
import { sql } from '@/lib/db'
import { linksMail } from '@/lib/mail'
import { rateLimit } from '@/lib/ratelimit'

export async function POST(r: Request) {
  const blocked = rateLimit(r, 'recover', 3)
  if (blocked) return blocked
  const { email } = (await r.json().catch(() => null)) ?? {}
  const mail = String(email || '').trim().toLowerCase()
  const ok = NextResponse.json({ ok: true })
  if (mail.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return ok
  const invs = await sql<Parameters<typeof linksMail>[1]>`
    select i.id, i.title, i.cents, i.status, i.account, i.product_id
    from invoices i join users u on u.id = i.user_id
    where u.email = ${mail} and i.account = ${ACCOUNT}
    order by i.id desc limit 10`
  if (invs.length) await linksMail(mail, invs)
  return ok
}
