import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { hashPw, checkPw, startSession, endSession } from '@/lib/auth'
import { limited, ipOf } from '@/lib/ratelimit'
export async function POST(r: Request) {
  const { action, email, password } = await r.json().catch(() => ({}))
  if (action === 'logout') { endSession(); return NextResponse.json({ ok: true }) }
  const mail = String(email || '').trim().toLowerCase(), pw = String(password || '')
  if (mail.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail) || pw.length < 8 || pw.length > 200)
    return NextResponse.json({ error: 'Revisa el correo y usa una contraseña de 8 caracteres o más' }, { status: 400 })
  if ((await limited(`auth:ip:${ipOf(r)}`, 15, 900)) || (await limited(`auth:mail:${mail}`, 8, 900)))
    return NextResponse.json({ error: 'Demasiados intentos. Prueba en unos minutos.' }, { status: 429 })
  if (action === 'register') {
    const [ex] = await sql`select id from accounts where email = ${mail}`
    if (ex) return NextResponse.json({ error: 'Ya existe una cuenta con ese correo' }, { status: 409 })
    const [a] = await sql`insert into accounts(email, pass) values(${mail}, ${await hashPw(pw)}) returning id`
    startSession(a.id)
    return NextResponse.json({ ok: true })
  }
  if (action === 'login') {
    const [a] = await sql`select id, pass from accounts where email = ${mail}`
    if (!a || !(await checkPw(pw, a.pass))) return NextResponse.json({ error: 'Correo o contraseña incorrectos' }, { status: 401 })
    startSession(a.id)
    return NextResponse.json({ ok: true })
  }
  return NextResponse.json({ error: 'Acción no válida' }, { status: 400 })
}
