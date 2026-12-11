import postgres from 'postgres'

const url = process.env.DATABASE_URL
const g = globalThis as typeof globalThis & { __sql?: postgres.Sql }
export const sql = (g.__sql ??= postgres(url || '', {
  prepare: false,
  max: 1,
  idle_timeout: 20,
  ssl: /localhost|127\.0\.0\.1/.test(url || '') ? false : 'require',
}))

type Invoice = {
  id: number
  user_id: number
  cents: number
  kind: string
  status: string
  title: string | null
  product_id: number | null
  account: string
  email: string
}

export async function invoice(id: number, acc: string) {
  const [row] = await sql<Invoice[]>`
    select i.*, u.email from invoices i join users u on u.id = i.user_id
    where i.id = ${id} and i.account = ${acc}`
  return row ?? null
}

type Customer = { id: number; user_id: number; account: string; customer: string }

export async function customerOf(userId: number, acc: string, query: postgres.Sql | postgres.TransactionSql = sql) {
  const [row] = await query<Customer[]>`select * from customers where user_id = ${userId} and account = ${acc}`
  return row ?? null
}
