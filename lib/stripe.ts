import Stripe from 'stripe'
import { createHmac, timingSafeEqual } from 'crypto'
import { ACCOUNT, creds } from './accounts'

const clients = new Map<string, Stripe>()
const lifetime = 30 * 24 * 60 * 60

export function stripeFor(acc: string): Stripe {
  const cached = clients.get(acc)
  if (cached) return cached
  if (acc !== ACCOUNT) throw new Error('Cuenta de Stripe desconocida')
  const { sk } = creds()
  const stripe = new Stripe(sk, { apiVersion: '2025-02-24.acacia' })
  clients.set(acc, stripe)
  return stripe
}

const signature = (acc: string, id: number, exp: string) =>
  createHmac('sha256', process.env.LINK_SECRET!).update(`${acc}.${id}.${exp}`).digest('hex')

export function sign(acc: string, id: number) {
  const exp = String(Math.floor(Date.now() / 1000) + lifetime)
  return `${exp}.${signature(acc, id, exp)}`
}

export function valid(acc: string, id: number, token: unknown) {
  if (acc !== ACCOUNT || !Number.isInteger(id) || id <= 0 || id > 2147483647 || typeof token !== 'string') return false
  const match = /^(\d{1,12})\.([a-f0-9]{64})$/.exec(token)
  if (!match || Number(match[1]) <= Math.floor(Date.now() / 1000)) return false
  const a = Buffer.from(signature(acc, id, match[1])), b = Buffer.from(match[2])
  return a.length === b.length && timingSafeEqual(a, b)
}
