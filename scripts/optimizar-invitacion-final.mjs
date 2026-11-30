import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

// Uso: node scripts/optimizar-invitacion-final.mjs [carpeta de referencias] [archivo de huellas]
// Convierte las 13 imágenes originales de Dennys a WebP responsivo en public/assets/invitacion-final/.
// No redibuja nada: solo recorta, aplica la máscara poligonal que el original hacía con <canvas> y reduce tamaños.
const base = process.argv[2] ?? join(homedir(), 'planificacion/eventos/referencias/invitacion-final');
const huellas = process.argv[3] ?? join(homedir(), 'planificacion/eventos/ejecucion/09/imagenes-origen.txt');
const origen = join(base, 'img');
const destino = 'public/assets/invitacion-final';
await mkdir(destino, { recursive: true });

// 1) Huellas de las imágenes de origen (para comprobar fidelidad).
const lineas = ['archivo\tsha256\tancho x alto\tbytes'];
for (const archivo of (await readdir(origen)).sort()) {
  const datos = await readFile(join(origen, archivo));
  const m = await sharp(datos).metadata();
  lineas.push(`${archivo}\t${createHash('sha256').update(datos).digest('hex')}\t${m.width}x${m.height}\t${datos.length}`);
}
await writeFile(huellas, lineas.join('\n') + '\n');

const buscar = async (n) => (await readdir(origen)).find((f) => f.startsWith(n + '-'));
const salidas = [];
async function emitir(nombre, ancho, tuberia, opciones) {
  const ruta = `${destino}/${nombre}-${ancho}.webp`;
  await tuberia.clone().resize({ width: ancho }).webp(opciones).toFile(ruta);
  salidas.push([ruta, (await stat(ruta)).size]);
}
const foto = { quality: 86, effort: 6 };
const alfa = { quality: 90, alphaQuality: 100, effort: 6 };

// 2) Escena (fondo/osito), también usada con desenfoque de fondo.
const escena = sharp(join(origen, await buscar('01')));
for (const w of [270, 540, 810, 1086]) await emitir('escena', w, escena, foto);

// 3) Adornos con transparencia.
const adornos = [['02', 'rama-izq', [363, 725]], ['03', 'rama-der', [363, 725]], ['04', 'divisor', [724, 1086]], ['05', 'adorno', [720, 1440]]];
for (const [n, nombre, anchos] of adornos) for (const w of anchos) await emitir(nombre, w, sharp(join(origen, await buscar(n))), alfa);

// 4) Fotos de regalos (272x144, ya pequeñas): sin reducir.
for (const n of ['06', '07', '08', '09', '10', '11']) {
  const ruta = `${destino}/regalo-${n}.webp`;
  await sharp(join(origen, await buscar(n))).webp({ quality: 92, alphaQuality: 100, effort: 6 }).toFile(ruta);
  salidas.push([ruta, (await stat(ruta)).size]);
}

// 5) Recortes poligonales del sobre (idénticos a makeCutout() del original).
async function recorte(archivo, crop, puntos, nombre, anchos) {
  const mascara = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${crop.width}" height="${crop.height}"><polygon fill="#fff" points="${puntos.map(([x, y]) => `${x - crop.x},${y - crop.y}`).join(' ')}"/></svg>`);
  const recortada = await sharp(join(origen, archivo))
    .extract({ left: crop.x, top: crop.y, width: crop.width, height: crop.height })
    .ensureAlpha()
    .composite([{ input: mascara, blend: 'dest-in' }])
    .png().toBuffer();
  for (const w of anchos) await emitir(nombre, w, sharp(recortada), alfa);
}
await recorte(await buscar('13'), { x: 240, y: 0, width: 1050, height: 1024 }, [[766, 14], [1258, 405], [1260, 989], [258, 989], [258, 405]], 'sobre-sellado', [525, 1050]);
await recorte(await buscar('12'), { x: 260, y: 495, width: 675, height: 680 }, [[553, 508], [814, 705], [913, 786], [875, 1012], [831, 1161], [342, 1158], [280, 856], [349, 710]], 'sobre-abierto', [338, 675]);

for (const [r, b] of salidas) console.log(r, b);
