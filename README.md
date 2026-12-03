# Pasarela propia sobre Stripe (Next.js + Supabase)

## 1. Supabase (gratis)
1. Crea un proyecto en supabase.com y guarda la contraseña de la base de datos.
2. Botón **Connect** > **Transaction pooler**: copia la cadena a `DATABASE_URL`.
3. **Project Settings > API**: copia la URL a `SUPABASE_URL` y la clave **secret** a `SUPABASE_SERVICE_KEY`. Nunca va en el código ni en GitHub.

## 2. En tu PC
1. `npm install` y copia `.env.example` a `.env.local` con tus claves **de prueba**.
2. `node --env-file=.env.local scripts/seed.mjs` crea las tablas y los productos de ejemplo.
3. Pon tus archivos en `files/` y súbelos con `node --env-file=.env.local scripts/upload.mjs` (crea el bucket privado).
4. Webhook local (sin iniciar sesión): `.\stripe listen --api-key sk_test_XXXX --all-snapshot --forward-to localhost:3000/api/stripe/webhook` y pega el `whsec_...` en `.env.local`.
5. `npm run dev` y abre http://localhost:3000.
6. Tarjetas de prueba: `4242 4242 4242 4242` (paga sin 3D) y `4000 0027 6000 3184` (el banco exige verificación: el pago falla).

## 3. Vercel
1. Sube el proyecto a un repositorio **privado** de GitHub. El `.gitignore` ya excluye `.env*`, `node_modules` y tus archivos de venta.
2. En Vercel: Add New > Project > importa el repositorio.
3. En **Environment Variables** pon las mismas variables de `.env.example` (sin `RATE_LIMIT_OFF`) y `BASE_URL` con tu URL de Vercel. **`NEXT_PUBLIC_STRIPE_PK` debe estar antes del primer despliegue**, porque se incrusta al compilar.
4. Despliega. Cada `git push` actualiza el sitio.
5. En Stripe (modo prueba): Desarrolladores > Webhooks > añadir endpoint `https://TU-URL/api/stripe/webhook` con el evento `payment_intent.succeeded`. Pon el `whsec_` que te da en `STRIPE_WEBHOOK_SECRET` en Vercel y haz Redeploy.

## Correo
- Sin `RESEND_API_KEY`, los correos se **imprimen en la consola**.
- Con Resend: `RESEND_API_KEY` y `MAIL_FROM` con un dominio verificado. Con `onboarding@resend.dev` solo puedes enviarte a ti mismo.
- Se envía: factura al comprar, "pago recibido" con descarga, y "reenviar enlaces" desde la portada.

## Protección
- Límites por IP, correo y factura en compra, guardado de tarjeta, pago y reenvío (tabla `hits`).
- El webhook solo procesa pagos con `metadata.pasarela_invoice` y que coincidan en cliente, importe y moneda con la factura. Los demás pagos de la cuenta se ignoran.
- Tablas con RLS activado: la API pública de Supabase no puede leerlas. Solo la app, por conexión directa.
- Las descargas son una URL firmada que caduca en 60 segundos, y solo con la factura pagada.
