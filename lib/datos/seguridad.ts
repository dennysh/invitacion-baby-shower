import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
export function crearToken() { return randomBytes(32).toString("hex"); }
export function hashToken(token: string) { return createHash("sha256").update(token).digest("hex"); }
export function compararHash(a: string, b: string) {
 const aa = Buffer.from(a, "hex"), bb = Buffer.from(b, "hex");
 return aa.length === 32 && bb.length === 32 && timingSafeEqual(aa, bb);
}

export function hashDispositivo(deviceId: string, sal = process.env.VOTE_SALT): string {
 if (!sal && process.env.NODE_ENV === "production") throw new Error("VOTE_SALT es obligatorio en producción");
 return createHash("sha256").update((sal || "eventos-desarrollo-votos") + deviceId).digest("hex");
}
