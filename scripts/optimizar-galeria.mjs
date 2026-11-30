import sharp from 'sharp';
import { mkdir, readdir } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';

// Uso: node scripts/optimizar-galeria.mjs <carpeta de fotos> [carpeta de salida]
// Entrada: JPG/PNG/WEBP/HEIC (los que lea sharp). Salida (por defecto public/assets/invitacion-final/galeria/):
//   <nn-nombre>-480.webp, -960.webp y -1440.webp (responsivo, calidad 85).
// Privacidad: se aplica la orientación EXIF (.rotate()) y NO se copia ningún metadato (sin GPS, cámara ni fecha):
// sharp solo conserva metadatos si se pide withMetadata()/keepExif(), que aquí no se usa. Al final se verifica cada archivo.
const entrada = process.argv[2];
const destino = process.argv[3] ?? 'public/assets/invitacion-final/galeria';
if (!entrada) { console.error('Falta la carpeta de fotos.\nUso: node scripts/optimizar-galeria.mjs <carpeta> [salida]'); process.exit(1); }
await mkdir(destino, { recursive: true });

const anchos = [480, 960, 1440];
const admitidas = new Set(['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif', '.avif', '.tif', '.tiff']);
const fotos = (await readdir(entrada)).filter((f) => admitidas.has(extname(f).toLowerCase())).sort();
if (!fotos.length) { console.error(`No hay fotos en ${entrada}.`); process.exit(1); }

const limpio = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
let error = false;
for (const [i, archivo] of fotos.entries()) {
  const nombre = `${String(i + 1).padStart(2, '0')}-${limpio(basename(archivo, extname(archivo))) || 'foto'}`;
  const base = sharp(join(entrada, archivo)).rotate();
  for (const w of anchos) {
    const ruta = join(destino, `${nombre}-${w}.webp`);
    await base.clone().resize({ width: w, withoutEnlargement: true }).webp({ quality: 85, effort: 6 }).toFile(ruta);
    const m = await sharp(ruta).metadata();
    if (m.exif || m.xmp || m.iptc) { console.error(`¡${ruta} conserva metadatos!`); error = true; }
  }
  console.log(`imagen: "/assets/invitacion-final/galeria/${nombre}"   // ${archivo}`);
}
if (error) process.exit(2);
console.log('\nCopia cada línea "imagen" en `galeria` de content/eventos/dennys-y-lisbeth.ts (ver docs/galeria.md). Sin metadatos EXIF/GPS.');
