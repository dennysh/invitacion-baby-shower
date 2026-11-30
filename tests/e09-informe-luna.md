# E09 · Informe Luna (ronda 4, galería)

- **Galería:** pruebas de enlaces ES/EN, panel `role=dialog`/`aria-modal`, pies localizados por defecto, marcador sin imagen, `img loading="lazy"` con imagen y cierre con Esc/restauración de foco.
- **Hoja de reserva:** comprobaciones de Tab/Shift+Tab atrapados, fondo `inert` y cierre con Esc.
- **Esquema:** `galeria` es opcional; rutas externas, relativas o con query son rechazadas.
- **typecheck:** pasa. **lint:** pasa.
- **vitest:** 55 archivos y 654 pruebas pasan; 2 fallan. `tests/l2-revelador-token.test.ts:133` da `EPERM` al lanzar un subproceso en este sandbox, sin modificar.
- **RECHAZO:** `lib/esquema-evento.ts` acepta `/assets/../secret` por la regex de `imagen`, aunque permite escapar del directorio de assets. La prueba correspondiente queda fallando; solo se modificaron pruebas e informe.
