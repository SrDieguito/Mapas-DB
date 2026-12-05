import { sign } from './stripe'
import nodemailer from 'nodemailer'

const base = () => (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
export const payLink = (id: number) => `${base()}/pay/${id}?t=${sign(id)}`
export const downloadLink = (id: number) => `${base()}/api/download?id=${id}&t=${sign(id)}`
const esc = (s: string) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const money = (c: number) => `$${(c / 100).toFixed(2)} USD`

function gmailCredentials() {
  const user = process.env.GMAIL_SMTP_USER?.trim()
  const pass = process.env.GMAIL_SMTP_APP_PASSWORD?.replace(/\s/g, '')
  return user && pass ? { user, pass } : null
}

export const canSendMail = () => Boolean(gmailCredentials() || process.env.RESEND_API_KEY) ||
  process.env.NODE_ENV !== 'production'

export async function sendMail(to: string, subject: string, html: string, text: string) {
  const auth = gmailCredentials()
  if (auth) {
    const smtp = nodemailer.createTransport({
      host: 'smtp.gmail.com', port: 465, secure: true, auth,
      connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
    })
    try {
      const result = await smtp.sendMail({
        from: { name: 'Voxel Maps', address: auth.user },
        to: { name: '', address: to },
        subject, html, text,
      })
      return result.accepted.length > 0
    } catch {
      console.error('Gmail SMTP: no se pudo enviar el correo')
      return false
    }
  }
  const key = process.env.RESEND_API_KEY
  if (!key && process.env.NODE_ENV === 'production') return false
  if (!key) { console.log(`\n[correo simulado]\nPara: ${to}\nAsunto: ${subject}\n${text}\n`); return true }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM || 'onboarding@resend.dev', to, subject, html, text }),
    })
    if (!r.ok) console.error('Resend error', r.status, await r.text())
    return r.ok
  } catch (e) {
    console.error('Resend: no se pudo enviar', e)
    return false
  }
}

const shell = (title: string, body: string) =>
  `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;padding:24px;color:#111"><h2 style="margin:0 0 12px">${title}</h2>${body}<p style="color:#666;font-size:13px;margin-top:24px">Si no hiciste esta compra, ignora este correo.</p></div>`
const button = (url: string, label: string) =>
  `<p><a href="${url}" style="display:inline-block;padding:12px 20px;background:#2fd0a2;color:#062018;font-weight:600;border-radius:8px;text-decoration:none">${label}</a></p><p style="color:#666;font-size:13px">O copia este enlace: ${url}</p>`

export const invoiceMail = (to: string, inv: { id: number; title: string; cents: number }) => {
  const url = payLink(inv.id)
  return sendMail(to, `Factura #${inv.id}: ${inv.title}`,
    shell(`Factura #${inv.id}`, `<p>${esc(inv.title)}: <b>${money(inv.cents)}</b></p>${button(url, 'Pagar factura')}`),
    `Factura #${inv.id} - ${inv.title} - ${money(inv.cents)}\nPagar: ${url}`)
}

export const paidMail = (to: string, inv: { id: number; title: string; cents: number; product_id?: number | null }) => {
  const dl = inv.product_id ? downloadLink(inv.id) : ''
  return sendMail(to, `Pago recibido: factura #${inv.id}`,
    shell('Pago recibido', `<p>${esc(inv.title)}: <b>${money(inv.cents)}</b></p>${dl ? button(dl, 'Descargar archivo') : ''}`),
    `Pago recibido - factura #${inv.id} - ${inv.title}\n${dl ? 'Descarga: ' + dl : ''}`)
}

export const linksMail = (to: string, invs: { id: number; title: string; cents: number; status: string }[]) => {
  const rows = invs.map(i => ({ ...i, url: i.status === 'paid' ? downloadLink(i.id) : payLink(i.id) }))
  const lbl = (s: string) => (s === 'paid' ? 'Descargar' : 'Pagar')
  return sendMail(to, 'Tus enlaces de factura',
    shell('Tus facturas', rows.map(i => `<p><b>#${i.id}</b> ${esc(i.title)} (${money(i.cents)})<br><a href="${i.url}">${lbl(i.status)}</a></p>`).join('')),
    rows.map(i => `#${i.id} ${i.title} (${money(i.cents)}) - ${lbl(i.status)}: ${i.url}`).join('\n'))
}
