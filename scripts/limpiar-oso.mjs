// Uso: node scripts/limpiar-oso.mjs ruta/oso-recorte.png
import sharp from 'sharp';
const {data, info} = await sharp(process.argv[2]).ensureAlpha().raw().toBuffer({resolveWithObject:true});
for(let i=0;i<data.length;i+=4){
  const [r,g,b,a]=data.subarray(i,i+4);
  // La acuarela es desaturada: rojo/amarillo saturado es contaminación del recorte.
  if((r>g*1.45 && r>b*1.5) || (r>150 && g>130 && b<Math.min(r,g)*.62)) data[i+3]=0;
  else if(a<240){ data[i]=205; data[i+1]=187; data[i+2]=158; }
}
await sharp(data,{raw:info}).resize({width:760}).webp({quality:78,alphaQuality:90,effort:6}).toFile('public/assets/oso.webp');
