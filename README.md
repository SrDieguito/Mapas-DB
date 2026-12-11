# Pasarela propia sobre Stripe (Next.js + Supabase)

## 1. Supabase (gratis)
1. Crea un proyecto en supabase.com y guarda la contraseña de la base de datos.
2. Botón **Connect** > **Transaction pooler**: copia la cadena a `DATABASE_URL`.
3. **Project Settings > API**: copia la URL a `SUPABASE_URL` y la clave **secret** a `SUPABASE_SERVICE_KEY`. Nunca va en el código ni en GitHub.

## 2. En tu PC
1. `npm install` y copia `.env.example` a `.env.local` con tus claves **de prueba**.
2. `node --env-file=.env.local scripts/seed.mjs` crea las tablas y los productos de ejemplo.
3. Pon tus archivos en `files/` y súbelos con `node --env-file=.env.local scripts/upload.mjs` (crea el bucket privado).
4. Ejecuta `.\stripe listen --api-key sk_test_XXXX --all-snapshot --forward-to localhost:3000/api/stripe/webhook/1` y guarda el secreto en `STRIPE_WH_1`.
5. `npm run dev` y abre http://localhost:3000.
6. Prueba con una tarjeta sin desafío y con una que solicite autenticación en el entorno de pruebas de Stripe.

## 3. Vercel
1. Sube el proyecto a un repositorio **privado** de GitHub. El `.gitignore` ya excluye `.env*`, `node_modules` y tus archivos de venta.
2. En Vercel: Add New > Project > importa el repositorio.
3. En Stripe, registra `https://TU-URL/api/stripe/webhook/1` para el evento `payment_intent.succeeded`.
4. En **Environment Variables** configura `BASE_URL`, `STRIPE_SK_1`, `STRIPE_PK_1` y el secreto del endpoint en `STRIPE_WH_1`. Mantén `MOTO_ENABLED=0` para cobros iniciados desde la tienda web.
5. Aplica `scripts/schema.sql` y completa la migración de datos si la tienda ya tenía facturas. Luego despliega.

## Migración de una tienda existente

Antes de aplicar el esquema, concilia los pagos en curso y revisa si hay facturas pendientes duplicadas. El índice único exige que quede como máximo una pendiente por usuario y producto.

```sql
select user_id, product_id, array_agg(id order by id) as invoices
from invoices
where status = 'pending' and product_id is not null
group by user_id, product_id
having count(*) > 1;
```

Si todas las facturas y clientes históricos pertenecían a la misma cuenta, configura esa cuenta con el sufijo `1` y ejecuta estas consultas después del esquema. Si los datos pertenecen a varias cuentas, verifica la cuenta de origen de cada registro antes de asignarla.

```sql
begin;
insert into customers(user_id, account, customer)
select id, '1', customer from users where customer is not null and customer <> ''
on conflict (user_id, account) do nothing;
update invoices set account = '1' where account is null;
commit;
```

Los clientes pueden recuperar los enlaces antiguos desde la portada. Los enlaces nuevos duran 30 días.

## Correo
- Sin `RESEND_API_KEY`, los correos se **imprimen en la consola**.
- Con Resend: `RESEND_API_KEY` y `MAIL_FROM` con un dominio verificado. Con `onboarding@resend.dev` solo puedes enviarte a ti mismo.
- Se envía: factura al comprar, "pago recibido" con descarga, y "reenviar enlaces" desde la portada.

## Protección
- El webhook solo procesa pagos con `metadata.pasarela_invoice` y que coincidan en cliente, importe y moneda con la factura. Los demás pagos de la cuenta se ignoran.
- Tablas con RLS activado: la API pública de Supabase no puede leerlas. Solo la app, por conexión directa.
- Las descargas son una URL firmada que caduca en 60 segundos, y solo con la factura pagada.
