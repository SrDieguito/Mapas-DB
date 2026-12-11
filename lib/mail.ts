import { sign } from './stripe'

const base = () => (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
export const payPath = (acc: string, id: number, t = sign(acc, id)) => `/pay/${id}?a=${acc}&t=${t}`
export const paymentUrl = (acc: string, id: number, t: string) => base() + payPath(acc, id, t)
export const payLink = (acc: string, id: number) => base() + payPath(acc, id)
export const downloadPath = (acc: string, id: number, t = sign(acc, id)) => `/api/download?id=${id}&a=${acc}&t=${t}`
export const downloadLink = (acc: string, id: number) => base() + downloadPath(acc, id)
const esc = (s: string) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const money = (c: number) => `$${(c / 100).toFixed(2)} USD`

// Sin RESEND_API_KEY el correo se imprime en la consola (útil en local). Con la clave, se envía por Resend.
export async function sendMail(to: string, subject: string, html: string, text: string) {
  const key = process.env.RESEND_API_KEY
  if (!key) { console.log(`\n[correo simulado]\nPara: ${to}\nAsunto: ${subject}\n${text}\n`); return }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM || 'onboarding@resend.dev', to, subject, html, text }),
    })
    if (!r.ok) console.error('Resend error', r.status, await r.text())
  } catch (e) { console.error('Resend: no se pudo enviar', e) }
}

const shell = (title: string, body: string) =>
  `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;padding:24px;color:#111"><h2 style="margin:0 0 12px">${title}</h2>${body}<p style="color:#666;font-size:13px;margin-top:24px">Si no hiciste esta compra, ignora este correo.</p></div>`
const button = (url: string, label: string) =>
  `<p><a href="${url}" style="display:inline-block;padding:12px 20px;background:#2fd0a2;color:#062018;font-weight:600;border-radius:8px;text-decoration:none">${label}</a></p><p style="color:#666;font-size:13px">O copia este enlace: ${url}</p>`

type MailInvoice = { id: number; title: string | null; cents: number; account: string }

export const invoiceMail = (to: string, inv: MailInvoice) => {
  const url = payLink(inv.account, inv.id)
  return sendMail(to, `Factura #${inv.id}: ${inv.title}`,
    shell(`Factura #${inv.id}`, `<p>${esc(inv.title ?? '')}: <b>${money(inv.cents)}</b></p>${button(url, 'Pagar factura')}`),
    `Factura #${inv.id} - ${inv.title} - ${money(inv.cents)}\nPagar: ${url}`)
}

export const paidMail = (to: string, inv: MailInvoice & { product_id: number | null }) => {
  const dl = inv.product_id ? downloadLink(inv.account, inv.id) : ''
  return sendMail(to, `Pago recibido: factura #${inv.id}`,
    shell('Pago recibido', `<p>${esc(inv.title ?? '')}: <b>${money(inv.cents)}</b></p>${dl ? button(dl, 'Descargar archivo') : ''}`),
    `Pago recibido - factura #${inv.id} - ${inv.title}\n${dl ? 'Descarga: ' + dl : ''}`)
}

export const linksMail = (to: string, invs: (MailInvoice & { status: string; product_id: number | null })[]) => {
  const rows = invs.map(i => {
    if (i.status === 'paid' && i.product_id) return { ...i, url: downloadLink(i.account, i.id), label: 'Descargar' }
    return { ...i, url: payLink(i.account, i.id), label: i.status === 'paid' ? 'Ver factura' : 'Pagar' }
  })
  return sendMail(to, 'Tus enlaces de factura',
    shell('Tus facturas', rows.map(i => `<p><b>#${i.id}</b> ${esc(i.title ?? '')} (${money(i.cents)})<br><a href="${i.url}">${i.label}</a></p>`).join('')),
    rows.map(i => `#${i.id} ${i.title} (${money(i.cents)}) - ${i.label}: ${i.url}`).join('\n'))
}
