import type Stripe from 'stripe'
import { sql } from './db'
import { paidMail } from './mail'

export async function confirmPayment(payment: Stripe.PaymentIntent, acc: string) {
  const id = Number(payment.metadata.pasarela_invoice)
  const customer = typeof payment.customer === 'string' ? payment.customer : payment.customer?.id
  if (payment.status !== 'succeeded' || payment.currency !== 'usd' || !customer
      || (payment.metadata.account && payment.metadata.account !== acc)
      || !Number.isInteger(id) || id <= 0 || id > 2147483647) return false

  const paid = await sql.begin(async tx => {
    const [inv] = await tx<(Parameters<typeof paidMail>[1] & { kind: string; user_id: number })[]>`
      update invoices set status = 'paid'
      where id = ${id} and account = ${acc} and status = 'pending' and cents = ${payment.amount_received}
        and user_id in (select user_id from customers where account = ${acc} and customer = ${customer})
      returning id, kind, user_id, title, cents, product_id, account`
    if (!inv) return null
    if (inv.kind === 'funds') {
      await tx`update users set balance = balance + ${inv.cents} where id = ${inv.user_id}`
    }
    const [user] = await tx<{ email: string }[]>`select email from users where id = ${inv.user_id}`
    return { ...inv, email: user.email }
  })
  if (paid) {
    await paidMail(paid.email, paid)
    return true
  }
  const [existing] = await sql`select 1 from invoices i join customers c on c.user_id = i.user_id and c.account = i.account
    where i.id = ${id} and i.account = ${acc} and i.status = 'paid' and i.cents = ${payment.amount_received}
      and c.customer = ${customer}`
  return !!existing
}
