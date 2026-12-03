import { readFile } from 'fs/promises'
import path from 'path'

const bucket = () => process.env.SUPABASE_BUCKET || 'files'
const cloud = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY)
const authHeaders = (): Record<string, string> => {
  const k = process.env.SUPABASE_SERVICE_KEY!
  // Las claves antiguas (service_role) son JWT y van también como Bearer; las nuevas (sb_secret_...) solo en apikey.
  return k.startsWith('eyJ') ? { apikey: k, Authorization: `Bearer ${k}` } : { apikey: k }
}

export type Delivery = { redirect: string } | { body: Buffer } | null

// Devuelve cómo entregar el archivo: en la nube, una URL firmada que caduca en 60 s (sin límite de tamaño de Vercel);
// en local (sin variables de Supabase), lee la carpeta files/.
export async function deliver(file: string): Promise<Delivery> {
  const name = path.basename(file)
  if (cloud()) {
    const base = process.env.SUPABASE_URL!.replace(/\/$/, '')
    const r = await fetch(`${base}/storage/v1/object/sign/${bucket()}/${encodeURIComponent(name)}`, {
      method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 60 }),
    })
    if (!r.ok) { console.error('Supabase Storage', r.status, await r.text()); return null }
    const { signedURL } = await r.json()
    // La API devuelve la ruta sin codificar: se arma la URL con el token y el nombre bien codificado.
    const token = new URL(signedURL, 'http://x').searchParams.get('token')
    if (!token) return null
    return { redirect: `${base}/storage/v1/object/sign/${bucket()}/${encodeURIComponent(name)}?token=${token}&download=${encodeURIComponent(name)}` }
  }
  try { return { body: await readFile(path.join(process.cwd(), 'files', name)) } } catch { return null }
}
