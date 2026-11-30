# Galería "Nuestra dulce espera" (plantilla `invitacion-final`)

Se abre desde el tercer enlace de la tarjeta (`Ver ubicación · Lista de regalos · Nuestra dulce espera`). Mientras una foto no tenga `imagen`, se ve el marcador del original ("Espacio para foto").

## Añadir fotos
1. Pon las fotos originales (JPG/PNG/HEIC…) en una carpeta, p. ej. `referencias/invitacion-final/galeria/`. El orden alfabético es el orden de la galería.
2. `node scripts/optimizar-galeria.mjs <carpeta> [salida]` deja `NN-nombre-480|960|1440.webp` en `public/assets/invitacion-final/galeria/` e imprime la línea `imagen: "…/NN-nombre"` de cada foto.
   - Aplica la orientación EXIF y **no conserva metadatos** (ni GPS, ni cámara, ni fecha); verifica cada archivo y falla si queda alguno.
3. En `content/eventos/dennys-y-lisbeth.ts`, dentro de `galeria`, agrega `imagen` a cada elemento (o más elementos) y ajusta `pie: {es, en}` si hace falta:
   ```ts
   galeria: [
     { imagen: "/assets/invitacion-final/galeria/01-eco", pie: { es: "Un primer vistazo a nuestro bebé", en: "A first glimpse of our baby" } },
   ],
   ```
4. Las fotos se cargan con `loading="lazy"` y `srcset` (480/960/1440 px). El recuadro es 4:5 y la foto se recorta al centro (`object-fit: cover`), así que conviene encuadrar en vertical.
