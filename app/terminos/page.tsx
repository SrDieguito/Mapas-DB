import { SITE } from '@/lib/site'
export const metadata = { title: `Términos | ${SITE.name}` }
export default function Page() {
  return (
    <main className="prose">
      <h1>Términos y condiciones</h1>
      <h2>Qué vendemos</h2>
      <p>Archivos digitales para Minecraft: mapas, builds, lobbies y minimapas. Recibes un enlace de descarga cuando se confirma el pago. No enviamos nada físico.</p>
      <h2>Licencia de uso</h2>
      <p>Puedes usar y modificar el archivo en tus mundos y servidores. No puedes revenderlo, compartirlo ni publicarlo, ni original ni modificado, ni regalarlo a terceros.</p>
      <h2>Compatibilidad</h2>
      <p>Lee la descripción de cada producto antes de comprar. No garantizamos que funcione con versiones de Minecraft o plugins que no se indiquen.</p>
      <h2>Pagos</h2>
      <p>Los pagos los procesa Stripe y los precios están en dólares estadounidenses (USD). No guardamos el número de tu tarjeta. Si tu banco rechaza el pago o la verificación 3D Secure no se completa, la compra no se realiza y no se te cobra.</p>
      <h2>Marcas</h2>
      <p>Minecraft es una marca de Mojang AB. {SITE.name} no está afiliado a Mojang ni a Microsoft.</p>
      <h2>Cambios</h2>
      <p>Podemos actualizar estos términos. Se aplican los vigentes en el momento de tu compra.</p>
    </main>
  )
}
