import postgres from 'postgres'

// Una sola conexión reutilizada (en Vercel, entre invocaciones). Usa el "Transaction pooler" de Supabase (puerto 6543).
const url = process.env.DATABASE_URL!
const g = globalThis as any
export const sql: postgres.Sql = (g.__sql ??= postgres(url, {
  prepare: false, // obligatorio con el pooler de transacciones
  max: 1,
  idle_timeout: 20,
  ssl: /localhost|127\.0\.0\.1/.test(url || '') ? false : 'require',
}))

export const invoice = async (id: unknown) => {
  const n = Number(id)
  if (!Number.isInteger(n) || n <= 0 || n > 2147483647) return null
  const [row] = await sql`
    select i.*, u.email, u.customer, i.expires_at <= now() and i.status = 'pending' as expired
    from invoices i join users u on u.id = i.user_id where i.id = ${n}`
  return (row as any) || null
}
