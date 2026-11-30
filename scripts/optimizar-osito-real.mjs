import sharp from 'sharp';
import { mkdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

// Uso: node scripts/optimizar-osito-real.mjs [directorio de las tres referencias]
const origen = process.argv[2] ?? join(homedir(), 'planificacion/eventos/referencias/osito-real');
await mkdir('public/assets/osito-real', { recursive: true });
await mkdir('public/og', { recursive: true });
for (const nombre of ['1-cerrado', '2-abriendose', '3-abierto']) {
  for (const width of [540, 810, 1086]) {
    const base = `public/assets/osito-real/${nombre}-${width}`;
    const source = sharp(join(origen, `${nombre}.jpeg`)).rotate().resize({ width });
    await source.clone().webp({ quality: 76, effort: 6 }).toFile(`${base}.webp`);
    await source.clone().avif({ quality: 49, effort: 6 }).toFile(`${base}.avif`);
    console.log(base, (await stat(`${base}.webp`)).size, 'webp;', (await stat(`${base}.avif`)).size, 'avif');
  }
}
// Recorte ancho centrado en la cara y el sobre; sin texto añadido.
await sharp(join(origen, '1-cerrado.jpeg')).extract({ left: 0, top: 350, width: 1086, height: 570 })
  .resize(1200, 630).jpeg({ quality: 76, mozjpeg: true }).toFile('public/og/osito-real.jpg');
console.log('OG:', (await stat('public/og/osito-real.jpg')).size);
