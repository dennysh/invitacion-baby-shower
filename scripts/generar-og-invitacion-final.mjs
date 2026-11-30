// Uso: node scripts/generar-og-invitacion-final.mjs <osito-lazo-transparente.png> <salida.jpg>
// Compone el osito original (sin redibujar) sobre fondo crema/salvia, 1200x630.
import sharp from "sharp";

const [src, out] = process.argv.slice(2);
const bg = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><radialGradient id="g" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#F6EAD2"/><stop offset="0.7" stop-color="#E9D6B3"/><stop offset="1" stop-color="#C9C79B"/></radialGradient></defs><rect width="1200" height="630" fill="url(#g)"/></svg>',
);
const osito = await sharp(src).resize({ height: 560 }).toBuffer();
await sharp(bg).composite([{ input: osito, gravity: "center" }]).jpeg({ quality: 86, mozjpeg: true }).toFile(out);
const m = await sharp(out).metadata();
console.log(m.width, m.height);
