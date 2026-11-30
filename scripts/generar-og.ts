import sharp from "sharp";
import { mkdir } from "node:fs/promises";

async function main() {
  await mkdir("public/og", { recursive: true });
  for (const plantilla of ["carta", "cajita"] as const) {
    const tarjeta = await sharp(`public/assets/${plantilla}-cerrada.webp`)
      .resize(310, 630, { fit: "contain", background: "#ded7bf" })
      .toBuffer();
    await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#f8f5ee" } })
      .composite([{ input: tarjeta, left: 445, top: 0 }])
      .jpeg({ quality: 78, mozjpeg: true })
      .toFile(`public/og/${plantilla}.jpg`);
  }
  const oso = await sharp("public/assets/oso.webp").resize(480, 540, { fit: "inside" }).toBuffer();
  const texto = Buffer.from(`<svg width="1200" height="630"><text x="580" y="230" font-family="serif" font-size="56" fill="#665241">¡Hola, bebé!</text><text x="580" y="310" font-family="serif" font-size="44" fill="#665241">Dennys y Lisbeth</text><text x="580" y="380" font-family="serif" font-size="30" fill="#665241">31 de diciembre · Baby shower</text></svg>`);
  await sharp({create:{width:1200,height:630,channels:3,background:"#fcf7ed"}}).composite([{input:oso,left:60,top:45},{input:texto}]).jpeg({quality:78,mozjpeg:true}).toFile("public/og/oso.jpg");
}
void main();
