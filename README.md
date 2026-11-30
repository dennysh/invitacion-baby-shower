# Eventos

Invitaciones de baby shower con Next.js App Router, TypeScript, Tailwind CSS y configuración de Cloudflare OpenNext. Los eventos piloto se validan desde `content/eventos/` con Zod.

## Desarrollo

1. `npm install`
2. Copia `.env.example` a `.env.local` y configura `NEXT_PUBLIC_SITE_URL` con la URL pública del sitio.
3. `npm run dev` abre el servidor local.

Rutas: `/es/ana-y-leo-carta`, `/en/ana-y-leo-carta`, `/es/ana-y-leo-cajita` y `/en/ana-y-leo-cajita`. Las rutas `/[slug]` redirigen al español.

## Comandos

- `npm run lint`: ESLint.
- `npm run typecheck`: TypeScript sin emitir archivos.
- `npm test`: Vitest (acepta temporalmente cero pruebas).
- `npm run og:generate`: regenera las imágenes estáticas OG con Sharp.
- `npm run build` y `npm start`: build de producción local.

La configuración para OpenNext/Cloudflare está en `open-next.config.ts` y `wrangler.jsonc`. Para cargar un secreto al Worker, ejecuta `npx wrangler secret put <NOMBRE>` y escribe el valor directamente en el prompt de Wrangler; no guardes secretos en `wrangler.jsonc` ni en el repositorio. La guía completa está en [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).

## RSVP y regalos (encargo 02)

`DATA_BACKEND` sin definir o `memoria` activa el modo demo: los datos desaparecen al reiniciar el proceso y no se comparten entre instancias. La página avisa de esta condición. `supabase` exige `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` de servidor; la aplicación falla al arrancar si faltan. Nunca usar un prefijo `NEXT_PUBLIC_` para esas variables.

Para activar Supabase, Dennys debe crear el proyecto, ejecutar `supabase/migrations/0001_regalos.sql` y configurar los nombres anteriores y `DATA_BACKEND`. La implementación queda pendiente de probar contra una base real. Las tablas tienen RLS y no hay políticas de acceso público; las funciones SQL solo permiten ejecución a `service_role`.

El catálogo vive en la configuración pública de cada evento. El correo se resuelve exclusivamente en `content/eventos-privado/anfitriones.ts`. Solo la respuesta a una reserva exitosa entrega correo, importe y token. El servidor calcula el importe desde el catálogo; conserva únicamente el hash SHA-256 del token. Las reservas duran 24 horas y la confirmación de envío es manual por el invitado; la confirmación por el anfitrión y su panel quedan para fase 2.

API (JSON, respuestas sin caché), con base `/api/eventos/[slug]`:

- `POST /rsvp`: `{ nombre, asiste, acompanantes, mensaje?, website? }`. `website` es el honeypot y debe estar vacío. Si no asiste, acompañantes debe ser cero. Cada respuesta crea una fila nueva; el futuro panel mostrará la última por nombre.
- `GET /regalos`: catálogo y estado público, más `modoDemo`; no devuelve nombres, correo ni credenciales de reserva.
- `POST /regalos/[id]/reservar`: `{ nombre }`. Devuelve `{ id, token, vence, monto, correo, amazon }` una sola vez.
- `POST /reservas/[id]/enviado` y `POST /reservas/[id]/cancelar`: `{ token }`.

Todos los cuerpos rechazan campos extra. Los códigos de error públicos son genéricos (`invalid_input`, `not_available`, `not_found`, `server_error`). La interfaz los traduce mediante los diccionarios.

Para pruebas aisladas: `crearRepositorioMemoria({ ahora: () => fecha, aportes: [] })`, con métodos `guardarRsvp`, `listarRegalos`, `reservar`, `cambiarReserva`. Cada fábrica tiene sus propios datos. `calcularEstadoRegalo` es una función pura que permite probar estados parciales con aportes de prueba; efectivo siempre es disponible. `esquemaRsvp`, `esquemaReserva` y `esquemaToken` son validadores exportados. `crearToken`, `hashToken`, `compararHash` y `manejarPeticion` también se exportan. En Vitest, simular `server-only` con `vi.mock("server-only", () => ({}))` antes de importar módulos exclusivos del servidor; conservar la protección en producción.

## Aportes en dinero: PayPal y PayPhone (encargo 05)

Código en `lib/pagos/` (interfaz `Pasarela` en `tipos.ts`; implementaciones `simulada`, `paypal`, `payphone`) y migración `supabase/migrations/0004_pagos.sql` (tabla `payments`, funciones `crear_pago` y `confirmar_pago`; RLS sin políticas). Sin SDK en el cliente: el invitado es redirigido al checkout alojado de la pasarela. Moneda siempre USD, fijada por el servidor.

- Efectivo: mínimo 5, máximo 2000. Productos: hasta lo que falta (mínimo 1 o el resto si es menor). Un producto con reserva vigente no acepta aportes; con aportes parciales no se reserva (se ofrece "aportar lo que falta").
- `paid` solo lo pone un webhook verificado (`procesarEvento`); el retorno del navegador nunca. Idempotente: el mismo evento dos veces crea una sola contribución (`payments.status` + `contributions.payment_id` único).
- API: `POST /api/eventos/[slug]/pagos` (`{gift_id,nombre,monto,mensaje?,proveedor,lang?,website?}` → `{id,urlPago}`), `GET /api/pagos/[id]` (estado), `GET /api/pagos/retorno/[proveedor]` (redirige a `/[lang]/[slug]/pago?id=`), `POST /api/pagos/webhook/[proveedor]`.
- **URL del webhook** (configúrala en el panel de cada pasarela): PayPal `https://<SITIO>/api/pagos/webhook/paypal` (eventos `PAYMENT.CAPTURE.COMPLETED` y `PAYMENT.CAPTURE.DENIED`; su id va en `PAYPAL_WEBHOOK_ID`); PayPhone `https://<SITIO>/api/pagos/webhook/payphone?token=<PAYPHONE_WEBHOOK_TOKEN>`.
- Variables (solo servidor, ver `.env.example`): `PAYMENTS_PROVIDER`, `PAYPAL_*`, `PAYPHONE_*`. Si faltan las credenciales de una pasarela, la UI la muestra "Próximamente" y la página no se rompe.
- `PAYMENTS_PROVIDER=simulada` (solo desarrollo) activa la página "Pasarela de prueba"; con `NODE_ENV=production` la app no arranca (`instrumentation.ts` → `validarPagos`). Para recorrer el flujo sin servidor: `npx tsx --conditions=react-server scripts/prueba-pagos.ts`.
- Pendiente de confirmar con sandbox real: ver las cabeceras de `lib/pagos/paypal.ts` y `lib/pagos/payphone.ts`.

Correcciones vuelta 1: los estados `cancelled` y `failed` son terminales. La referencia es inmutable y
única por proveedor. Reserva, creación y confirmación coordinan sobre el regalo (antes del pago).
Un pago `pending` de menos de 30 minutos bloquea reservar el producto completo; una reserva vigente
bloquea crear y confirmar aportes. Pasado ese plazo puede reservarse, y la confirmación tardía se
rechaza mientras exista esa reserva (requiere conciliación del comercio en sandbox).

PayPhone: autenticidad = consulta directa a PayPhone con token de servidor + token propio en la URL
del webhook; esto no es una firma criptográfica. Se aceptan `TransactionId`/`ClientTransactionId` y
sus variantes iniciales en minúscula; el acuse es `{"Response":true,"ErrorCode":"000"}`.
El retorno llama a Confirm con `id` y `clientTxId` dentro del flujo de cinco minutos, sin cambiar
el estado local: L1 se conserva porque únicamente el webhook consulta PayPhone autenticado,
normaliza la respuesta y llama al procesador de eventos que crea la contribución.
Por confirmar en sandbox: autorización de notificación externa y configuración del método
`NotificacionPago`, aceptación del token propio en URL, firma/autenticación adicional si existe,
reintentos de Confirm. `paymentId` de Prepare identifica la preparación; `provider_ref` queda vacío
hasta asignar el `TransactionId` verificado del webhook (sin sustituir referencias). Sin credenciales no se ha probado esta integración.
Documentación: https://docs.payphone.app/notificacion-externa y https://docs.payphone.app/boton-de-pago.

La plantilla `osito-real` abre la invitación con tres fotografías completas y fundidos accesibles. `node scripts/optimizar-osito-real.mjs [directorio de referencias]` genera WebP/AVIF responsivos y el recorte OG; sin argumento usa las referencias locales de ENCARGO_08.
