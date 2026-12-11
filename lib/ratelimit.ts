const requests = new Map<string, { timestamps: number[]; windowMs: number }>()
let lastCleanup = 0

export function limit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now()
  if (now - lastCleanup >= 60_000) {
    for (const [key, entry] of requests) {
      if (entry.timestamps[entry.timestamps.length - 1] <= now - entry.windowMs) requests.delete(key)
    }
    lastCleanup = now
  }
  const timestamps = (requests.get(key)?.timestamps ?? []).filter(time => time > now - windowMs)
  if (timestamps.length >= max) return false
  timestamps.push(now)
  requests.set(key, { timestamps, windowMs })
  return true
}

export function ipOf(req: Request) {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim()
    || req.headers.get('x-real-ip')?.trim()
    || 'unknown'
}

export function rateLimit(req: Request, route: string, max: number) {
  if (!limit(`${ipOf(req)}:${route}`, max, 60_000)) {
    return Response.json({ error: 'Demasiadas peticiones. Intenta de nuevo en un minuto.' }, {
      status: 429, headers: { 'Retry-After': '60' },
    })
  }
}
