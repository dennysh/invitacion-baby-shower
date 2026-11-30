// Descarga (una sola vez) el subconjunto latino de las fuentes de la invitación final y las guarda en el repositorio,
// para servirlas con next/font/local desde el propio dominio. Licencia: SIL Open Font License (Google Fonts).
// Uso: node scripts/descargar-fuentes-invitacion-final.mjs
import { mkdir, writeFile } from 'node:fs/promises';

const destino = 'components/invitacion-final/fuentes';
await mkdir(destino, { recursive: true });
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const familias = [
  ['cormorant-garamond-normal', 'Cormorant+Garamond:wght@400..700'],
  ['cormorant-garamond-italic', 'Cormorant+Garamond:ital,wght@1,400..700'],
  ['cinzel', 'Cinzel:wght@400..900'],
  ['great-vibes', 'Great+Vibes'],
];
for (const [nombre, familia] of familias) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${familia}&display=swap`, { headers: { 'User-Agent': UA } })).text();
  const bloque = css.split('}').find((b) => /\/\* latin \*\//.test(b));
  const url = bloque?.match(/url\((https:[^)]+\.woff2)\)/)?.[1];
  if (!url) throw new Error('Sin subconjunto latino para ' + nombre);
  const datos = Buffer.from(await (await fetch(url)).arrayBuffer());
  await writeFile(`${destino}/${nombre}.woff2`, datos);
  console.log(nombre, datos.length);
}
