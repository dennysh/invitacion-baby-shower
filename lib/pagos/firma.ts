import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/** Comparación en tiempo constante; tolera longitudes distintas comparando resúmenes SHA-256. */
export function iguales(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest(), hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export const hmacHex = (clave: string, cuerpo: string) => createHmac("sha256", clave).update(cuerpo).digest("hex");

/** Firma HMAC-SHA256 hexadecimal verificada en tiempo constante. */
export function firmaValida(clave: string, cuerpo: string, firma: string | null): boolean {
  return !!firma && /^[a-f0-9]{64}$/.test(firma) && iguales(hmacHex(clave, cuerpo), firma);
}
