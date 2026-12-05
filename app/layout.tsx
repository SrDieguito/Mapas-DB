import './globals.css'
import Link from 'next/link'
import { Pixelify_Sans, Hanken_Grotesk } from 'next/font/google'
import { SITE, contactHref } from '@/lib/site'
const px = Pixelify_Sans({ subsets: ['latin'], variable: '--font-px', display: 'swap' })
const body = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-body', display: 'swap' })
export const metadata = { title: `${SITE.name} | Mapas de Minecraft`, description: 'Mapas de minijuegos, lobbies y minimapas de Minecraft. Descarga inmediata.' }
const Mark = () => (
  <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
    <polygon points="14,2 26,8.5 14,15 2,8.5" fill="#fff" /><polygon points="2,8.5 14,15 14,27 2,20.5" fill="#8a8a8a" /><polygon points="26,8.5 14,15 14,27 26,20.5" fill="#3d3d3d" />
  </svg>
)
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${px.variable} ${body.variable}`}>
      <body>
        <header className="top">
          <Link href="/" className="logo"><Mark />{SITE.name}</Link>
          <nav><Link href="/#catalogo">Catálogo</Link><Link href="/cuenta">Mi cuenta</Link>{contactHref && <a href={contactHref}>Contacto</a>}</nav>
        </header>
        {children}
        <footer className="foot">
          <div><Link href="/terminos">Términos</Link><Link href="/reembolsos">Reembolsos</Link>{contactHref && <a href={contactHref}>Contacto</a>}</div>
          <p>Productos digitales. Minecraft es una marca de Mojang AB; {SITE.name} no está afiliado a Mojang ni a Microsoft.</p>
        </footer>
      </body>
    </html>
  )
}
