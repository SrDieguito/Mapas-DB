export const ACCOUNT = '1'
export const MOTO = process.env.MOTO_ENABLED === '1'

export function creds() {
  const sk = process.env.STRIPE_SK_1
  const pk = process.env.STRIPE_PK_1
  const wh = process.env.STRIPE_WH_1
  if (!sk) throw new Error('Falta STRIPE_SK_1')
  if (!pk) throw new Error('Falta STRIPE_PK_1')
  if (!wh) throw new Error('Falta STRIPE_WH_1')
  return { sk, pk, wh }
}
