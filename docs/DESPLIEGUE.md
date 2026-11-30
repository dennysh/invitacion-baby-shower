# Despliegue de prueba en Cloudflare

El Worker se llama `babyshower` y sirve `https://babyshower.dennysh.com`. La primera publicación es un **sitio de prueba**: `SITE_MODE=prueba` muestra el aviso, bloquea la indexación y los datos viven en memoria. Desaparecen al reiniciar el Worker y no se comparten entre instancias. Los pagos quedan desactivados (la interfaz muestra “Próximamente” hasta configurar una pasarela real).

## Preparar y publicar

Desde la laptop de Dennys, en la raíz del repositorio:

1. Inicia sesión en la cuenta Cloudflare que administra `dennysh.com`:

   ```sh
   npx wrangler login
   ```

   Si el navegador está en otro computador y la laptop no puede abrir allí el navegador de autenticación, ejecuta este túnel **en el computador donde está el navegador** (reemplaza `<usuario>` por el usuario SSH de la laptop):

   ```sh
   ssh -L 8976:localhost:8976 <usuario>@<laptop>
   ```

   Deja esa conexión abierta. Luego, en la laptop, ejecuta `npx wrangler login`; abre en el navegador de tu computador la URL de autenticación que Wrangler indique. El túnel reenvía el callback del puerto 8976 a Wrangler en la laptop.

2. Genera el secreto de votos en la laptop y cárgalo en Wrangler. No lo incluyas en un comando ni lo guardes en el repositorio:

   ```sh
   openssl rand -hex 32
   npx wrangler secret put VOTE_SALT
   ```

   Copia el resultado de OpenSSL al prompt privado de `secret put`.

3. Genera un token de revelación independiente por evento. Por ejemplo:

   ```sh
   npm run revelador:token -- ana-y-leo-carta
   ```

   El comando imprime dos líneas: `REVEAL_TOKEN_HASH_ANA_Y_LEO_CARTA=<hash SHA-256>` y el enlace `/es/ana-y-leo-carta/revelar#<token>`. Carga **solo el valor hash** (sin el nombre ni `=`) en el prompt de Wrangler:

   ```sh
   npx wrangler secret put REVEAL_TOKEN_HASH_ANA_Y_LEO_CARTA
   ```

   Conserva el enlace completo en un lugar privado para entregarlo a quien deba revelar; el token que va después de `#` no se puede recuperar desde el hash. No publiques ni pierdas el enlace. Repite para `ana-y-leo-cajita` con `npm run revelador:token -- ana-y-leo-cajita` y `wrangler secret put REVEAL_TOKEN_HASH_ANA_Y_LEO_CAJITA`. Los hashes van como secretos de Wrangler; el enlace se guarda aparte. No pongas ninguno en `wrangler.jsonc`, `.env.example`, README, historial de shell o Git. No configures secretos de pago en el sitio de prueba.

4. Construye y publica:

   ```sh
   npx opennextjs-cloudflare build
   npx opennextjs-cloudflare deploy
   ```

   `wrangler.jsonc` establece nombre, dominio custom, fecha de compatibilidad, `nodejs_compat` y variables públicas (`SITE_MODE=prueba`, `DATA_BACKEND=memoria`). No hay que crear DNS manualmente; el dominio debe pertenecer a la zona Cloudflare de la cuenta autenticada.

## Comprobar y volver atrás

Abrir `https://babyshower.dennysh.com/es/ana-y-leo-carta`, recorrer la invitación y comprobar el aviso de prueba. En terminal:

```sh
curl -I https://babyshower.dennysh.com/es/ana-y-leo-carta
curl https://babyshower.dennysh.com/robots.txt
npx wrangler versions list
```

La página debe responder correctamente con cabeceras de seguridad; `robots.txt` debe incluir `Disallow: /`. Verifica también `/api/eventos/ana-y-leo-carta/regalos` para confirmar que la API responde. Para una versión publicada que falla, identifica la versión previa con `wrangler versions list` y vuelve a ella desde el panel de Cloudflare o mediante `npx wrangler rollback`.

En la **primera publicación** aún no existe una versión anterior a la cual volver: el rollback no aplica. Para retirar esa primera publicación, borra el Worker y su dominio desde el panel de Cloudflare; `npx wrangler delete` también lo elimina, pero úsalo únicamente con permiso de Dennys.

## Comprobación local sin cuenta

No hace falta iniciar sesión ni desplegar. Wrangler toma `DATA_BACKEND` y `SITE_MODE` de `wrangler.jsonc`; los secretos de desarrollo van en `.dev.vars`, que está excluido de Git. Crea temporalmente este archivo en la raíz:

```dotenv
VOTE_SALT=prueba-local-vote-salt-no-usar-en-produccion-2026
REVEAL_TOKEN_HASH_ANA_Y_LEO_CARTA=a8ae6e6ee929abea3afcfc5258c8ccd6f85273e0d4626d26c7279f3250f77c8e
REVEAL_TOKEN_HASH_ANA_Y_LEO_CAJITA=7b9d07f2404b102b3c62fede026097c5ab81668f18414abd8ea560cecb008006
```

Estos valores son inventados y solo sirven en el preview local; no los cargues a Cloudflare ni los uses en producción. Construye y ejecuta:

```sh
npx opennextjs-cloudflare build
npx opennextjs-cloudflare preview
```

Visita `/es/ana-y-leo-carta` y comprueba invitación, regalos, muro y encuesta. El primer hash corresponde al token hexadecimal de 64 caracteres `0123456789abcdef` repetido cuatro veces; prueba `/es/ana-y-leo-carta/revelar#0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef` para completar la revelación. Para `ana-y-leo-cajita`, el hash de ejemplo corresponde a `fedcba9876543210` repetido cuatro veces. Reiniciar el preview borra los datos en memoria. Comprueba cabeceras con `curl -I http://localhost:8787/es/ana-y-leo-carta` y robots con `curl http://localhost:8787/robots.txt`. Los assets estáticos usan [public/_headers](../public/_headers), que duplica las cabeceras de `lib/cabeceras-seguridad.ts`; mantén ambos archivos sincronizados al cambiar la política. Al terminar, detén preview y **borra `.dev.vars`**.

### Evento Dennys y Lisbeth

La raíz redirige a `/es/dennys-y-lisbeth`; también existe `/en/dennys-y-lisbeth`. Configurar en el Worker el secreto de servidor `REVEAL_TOKEN_HASH_DENNYS_Y_LISBETH` para autorizar la revelación de este evento. Guardar únicamente el hash; nunca publicar el token ni su valor en el repositorio.

#### Comprar en farmacias, entrega y aportes (plantilla `invitacion-final`)

Todo se configura en `content/eventos/dennys-y-lisbeth.ts` (validado con zod al arrancar; un valor inválido hace fallar el build).

**Tiendas de farmacia por artículo.** En cada regalo, `tiendas: [{ farmacia, url }]`. `farmacia` es `fybeca`, `pharmacys`, `cruz-azul` o `medicity`; la URL debe ser `https`, sin usuario/contraseña ni puerto, y del dominio exacto de esa farmacia (con o sin `www.`): `fybeca.com`, `pharmacys.com.ec`, `farmaciascruzazul.ec`, `farmaciasmedicity.com`. Cualquier otro dominio (incluidos parecidos como `fybeca.com.evil.com`) falla. Los botones "Comprar en …" aparecen en la hoja de reserva **solo después de reservar** y solo para las tiendas de ese artículo. Formas de URL verificadas: Fybeca `https://www.fybeca.com/search?q=<término>`; Pharmacys, Cruz Azul y Medicity `https://<dominio>/<término>?_q=<término>&map=ft` (con el término codificado). Para añadir una farmacia nueva hay que ampliar `dominiosFarmacia` en `lib/esquema-evento.ts` y el diccionario (`tiendas`).

**Entrega.** `entrega: { modo: "evento" | "direccion", direccion?, notas?: {es,en} }`. Por defecto `"evento"` (llevarlo el día del baby shower o comprarlo en línea, recogerlo y traerlo; `notas` reemplaza ese texto). Con `"direccion"`, la dirección se muestra **solo en la hoja de reserva y solo tras reservar**, con botón copiar. Se entrega desde el servidor: en la respuesta de reservar y en `POST /api/eventos/<slug>/reservas/<id>/consulta` con el token de esa reserva (token ajeno, falso o reserva vencida: 409 sin datos). No está en el HTML, en las props de la página, en el OG ni en `/regalos`. **No escribas la dirección real en el repositorio**: define el secreto/variable de servidor `ENTREGA_DIRECCION_<SLUG_EN_MAYÚSCULAS>` (para este evento, `ENTREGA_DIRECCION_DENNYS_Y_LISBETH`; en Cloudflare, `wrangler secret put ENTREGA_DIRECCION_DENNYS_Y_LISBETH`) y cambia `modo` a `"direccion"`. El campo `entrega.direccion` existe solo como alternativa; la variable tiene prioridad. Si el modo es `"direccion"` pero no hay dirección, se muestra el texto del modo `"evento"`.

**Aportes.** `aportes: { deuna?, transferencia?, paypal?, payphone? }`; sin `aportes` (o vacío) la tarjeta "Aporte para el bebé" no aparece. La hoja muestra, en este orden y solo si hay datos: Deuna QR → Transferencia → PayPal → PayPhone.
- `deuna: { qr: "/assets/…png|webp|jpg", telefono? }`: imagen local en `public/assets/` (no se admiten URLs externas por la CSP). Si cambia el QR, comprueba que sigue leyéndose.
- `transferencia: { banco, tipo: {es,en}, numero, titular, cedula? }`: los datos **no** viajan en el HTML ni en las props de la página; se piden a `GET /api/eventos/<slug>/aportes/transferencia` cuando alguien toca "Mostrar datos". Siguen siendo públicos para quien conozca esa URL (no hay reserva de por medio).
- `paypal: "https://www.paypal.me/<usuario>"`: solo `paypal.me` / `www.paypal.me`, con usuario. Ya puesto para dennys-y-lisbeth (`https://paypal.me/dennyshd`): aparece al final como "PayPal (desde el exterior)".
- `payphone: "https://…"`: solo `payphone.app`, `www.payphone.app` o `pay.payphonetodoesposible.com`. Opcional; hoy no se usa.
La página no guarda datos de tarjeta: el pago ocurre en la app de cada servicio.
