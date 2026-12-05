import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const dummy = '0'.repeat(32) + ':' + '0'.repeat(128)

export const validPassword = (password: string) => password.length >= 12 && password.length <= 128

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const key = await derive(password, salt, 64) as Buffer
  return salt + ':' + key.toString('hex')
}

export async function checkPassword(password: string, hash: string | null | undefined) {
  if (!password || password.length > 128) return false
  const [salt, expected] = (hash || dummy).split(':')
  const key = await derive(password, salt, 64) as Buffer
  return timingSafeEqual(key, Buffer.from(expected, 'hex')) && Boolean(hash)
}
