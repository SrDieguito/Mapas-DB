import { sign } from './stripe'
import nodemailer from 'nodemailer'
import { SITE } from './site'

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
        from: { name: SITE.name, address: auth.user },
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

function accountEmail(title: string, body: string, note: string) {
  return `<div style="background:#edf5ed;padding:28px 12px;font-family:Arial,sans-serif;color:#16251d">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:540px;margin:auto;background:#fff;border-radius:16px;overflow:hidden">
      <tr><td style="padding:26px 32px;background:#102b21;color:#aef08a;font-size:18px;font-weight:bold">◆ &nbsp; ${esc(SITE.name)}</td></tr>
      <tr><td style="padding:28px 32px">
        <h1 style="margin:0 0 16px;font-size:26px;color:#102b21">${esc(title)}</h1>
        ${body}
        <p style="margin:25px 0 0;padding-top:18px;border-top:1px solid #dce9de;color:#52665a;font-size:13px;line-height:1.5">${esc(note)}</p>
      </td></tr>
    </table></div>`
}

export function registrationMail(to: string, url: string) {
  const title = 'Confirma tu correo'
  const html = accountEmail(title,
    `<p style="line-height:1.6">Bienvenido a ${esc(SITE.name)}. Confirma tu correo para crear tu contraseña y consultar tus compras.</p>
     <p><a href="${esc(url)}" style="display:inline-block;padding:12px 20px;background:#aef08a;color:#102b21;border-radius:8px;font-weight:bold;text-decoration:none">Crear mi contraseña</a></p>
     <p style="font-size:13px;line-height:1.5">Si el botón no abre, copia este enlace<br><span style="word-break:break-all">${esc(url)}</span></p>`,
    'El enlace caduca en 15 minutos. Si no solicitaste una cuenta, puedes ignorar este correo.')
  return sendMail(to, title, html, `Confirma tu correo y crea tu contraseña: ${url}\nEl enlace caduca en 15 minutos.`)
}

export function recoveryMail(to: string, code: string) {
  const title = 'Restablece tu contraseña'
  const html = accountEmail(title,
    `<p style="line-height:1.6">Ingresa este código en la pantalla de recuperación para elegir una contraseña nueva.</p>
     <p style="padding:20px;background:#eaf8df;border-radius:10px;text-align:center;color:#102b21;font:bold 30px monospace;letter-spacing:8px">${esc(code)}</p>`,
    'El código caduca en 10 minutos. Si no solicitaste el cambio, puedes ignorar este correo.')
  return sendMail(to, title, html, `Tu código es ${code}. Caduca en 10 minutos.`)
}

export const invoiceMail = (to: string, inv: { id: number; account_number: number; title: string; cents: number }) => {
  const url = payLink(inv.id)
  return sendMail(to, `Factura #${inv.account_number}: ${inv.title}`,
    shell(`Factura #${inv.account_number}`, `<p>${esc(inv.title)}: <b>${money(inv.cents)}</b></p><p>Disponible durante una hora.</p>${button(url, 'Pagar factura')}`),
    `Factura #${inv.account_number} - ${inv.title} - ${money(inv.cents)}\nPagar durante una hora: ${url}`)
}

export const paidMail = (to: string, inv: { id: number; account_number: number; title: string; cents: number; product_id?: number | null }) => {
  const dl = inv.product_id ? downloadLink(inv.id) : ''
  return sendMail(to, `Pago recibido: factura #${inv.account_number}`,
    shell('Pago recibido', `<p>${esc(inv.title)}: <b>${money(inv.cents)}</b></p>${dl ? button(dl, 'Descargar archivo') : ''}`),
    `Pago recibido - factura #${inv.account_number} - ${inv.title}\n${dl ? 'Descarga: ' + dl : ''}`)
}

export const linksMail = (to: string, invs: { id: number; account_number: number; title: string; cents: number; status: string; product_id: number | null }[]) => {
  const rows = invs.map(i => {
    const download = i.status === 'paid' && i.product_id
    return { ...i, url: download ? downloadLink(i.id) : payLink(i.id),
      label: download ? 'Descargar' : i.status === 'paid' ? 'Ver factura' : 'Pagar' }
  })
  return sendMail(to, 'Tus enlaces de factura',
    shell('Tus facturas', rows.map(i => `<p><b>#${i.account_number}</b> ${esc(i.title)} (${money(i.cents)})<br><a href="${i.url}">${i.label}</a></p>`).join('')),
    rows.map(i => `#${i.account_number} ${i.title} (${money(i.cents)}) - ${i.label}: ${i.url}`).join('\n'))
}
