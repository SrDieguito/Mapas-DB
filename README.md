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
6. En modo prueba, usa `4242 4242 4242 4242` para un pago normal y `4000 0025 0000 3155` para probar la autenticación del banco.

## 3. Vercel
1. Sube el proyecto a un repositorio **privado** de GitHub. El `.gitignore` ya excluye `.env*`, `node_modules` y tus archivos de venta.
2. En Vercel: Add New > Project > importa el repositorio.
3. En **Environment Variables** pon las mismas variables de `.env.example` (sin `RATE_LIMIT_OFF`) y `BASE_URL` con tu URL de Vercel. **`NEXT_PUBLIC_STRIPE_PK` debe estar antes del primer despliegue**, porque se incrusta al compilar.
4. Despliega. Cada `git push` actualiza el sitio.
5. En Stripe (modo prueba): Desarrolladores > Webhooks > añadir endpoint `https://TU-URL/api/stripe/webhook` con el evento `payment_intent.succeeded`. Pon el `whsec_` que te da en `STRIPE_WEBHOOK_SECRET` en Vercel y haz Redeploy.

## Correo

1. En la cuenta de Gmail que enviará los correos, activa la verificación en dos pasos y crea una [contraseña de aplicación](https://myaccount.google.com/apppasswords).
2. Configura `GMAIL_SMTP_USER` con el correo completo y `GMAIL_SMTP_APP_PASSWORD` con la contraseña de aplicación. En local van en `.env.local`. En Vercel van en las variables de entorno del proyecto.
3. Configura `BASE_URL` con la URL de la tienda para que funcionen los enlaces del correo.

Gmail envía verificaciones de cuenta, códigos de recuperación, facturas y enlaces de descarga. Resend sigue disponible como alternativa con `RESEND_API_KEY` y `MAIL_FROM`. En desarrollo, sin proveedor, los correos se imprimen en consola.

## Cuenta y facturación

- En una base existente, ejecuta `scripts/schema.sql` en el editor SQL de Supabase antes de desplegar. El script se puede volver a ejecutar.
- El cliente verifica su correo al crear la cuenta e inicia sesión con correo y contraseña. Los clientes que ya tenían facturas configuran su primera contraseña en **Crear cuenta** con el mismo correo.
- En **Olvidé mi contraseña**, el cliente recibe un código de seis dígitos válido durante diez minutos y hasta cinco intentos de verificación. El cambio de contraseña cierra las sesiones anteriores.
- Para pagar, el cliente inicia sesión con el correo de la factura. Stripe recoge los datos de facturación y ofrece guardar y administrar tarjetas durante el pago. Las tarjetas del flujo anterior pueden necesitar guardarse de nuevo para que Stripe las muestre con consentimiento.
- Si tienes facturas pendientes de la versión anterior, concilia en Stripe los pagos ya iniciados antes de activar el flujo nuevo.
- Las facturas se numeran por cuenta. Las nuevas vencen una hora después de emitirse. Las facturas anteriores sin fecha registrada tienen una hora desde la migración.
- La clave pública de Stripe, la clave secreta y el secreto del webhook deben corresponder al mismo entorno. Si un intento existente pertenece al otro modo, consulta su estado allí antes de pedir otro pago.

## Protección
- Límites por IP, correo y factura en compra, preparación del pago y reenvío (tabla `hits`).
- El webhook comprueba la factura, el importe, la moneda y el identificador de pago. Para facturas anteriores sin identificador guardado, comprueba el cliente de Stripe.
- Tablas con RLS activado: la API pública de Supabase no puede leerlas. Solo la app, por conexión directa.
- Las descargas son una URL firmada que caduca en 60 segundos, y solo con la factura pagada.
