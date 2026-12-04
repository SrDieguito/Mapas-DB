import { SITE } from '@/lib/site'
export const metadata = { title: `Reembolsos | ${SITE.name}` }
export default function Page() {
  return (
    <main className="prose">
      <h1>Política de reembolsos</h1>
      <p>Vendemos productos digitales que se entregan al instante, por eso las compras <b>no son reembolsables</b> una vez que el pago se confirma y el enlace de descarga está disponible.</p>
      <h2>Cuándo sí reembolsamos</h2>
      <ul>
        <li>Te cobraron dos veces la misma compra.</li>
        <li>El archivo no se puede descargar o está dañado y no logramos corregirlo.</li>
        <li>El producto no corresponde a lo que se describe en la tienda.</li>
      </ul>
      <h2>Pagos rechazados</h2>
      <p>Si tu banco rechaza el pago o la verificación 3D Secure no se completa, la compra no se realiza. Si ves un cargo pendiente, tu banco lo libera solo en unos días.</p>
      <h2>Cómo pedirlo</h2>
      <p>Escríbenos dentro de los 7 días siguientes a la compra, con el correo que usaste y el número de factura. Revisamos cada caso y respondemos por correo. Pedirnos ayuda antes de abrir una disputa con tu banco nos permite resolverlo más rápido.</p>
    </main>
  )
}
