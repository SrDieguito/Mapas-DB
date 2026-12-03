import Stripe from 'stripe'
import { createHmac, timingSafeEqual } from 'crypto'
export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)
export const sign = (id: number) => createHmac('sha256', process.env.LINK_SECRET!).update(String(id)).digest('hex')
export const valid = (id: number, t: string) => {
  const a = Buffer.from(sign(id)), b = Buffer.from(t || '')
  return a.length === b.length && timingSafeEqual(a, b)
}
