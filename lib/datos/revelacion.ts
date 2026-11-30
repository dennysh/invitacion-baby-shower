import "server-only";
import { z } from "zod";
import { buscarEvento } from "@/lib/eventos";
import { obtenerRepositorio } from ".";
import { ErrorDatos } from "./tipos";
import { compararHash, hashToken } from "./seguridad";
const esquema = z.discriminatedUnion("accion", [z.object({accion:z.literal("guardar"),gender:z.enum(["boy","girl"])}).strict(),z.object({accion:z.literal("revelar")}).strict()]);
export function nombreHashRevelador(slug: string) { return `REVEAL_TOKEN_HASH_${slug.replaceAll("-","_").toUpperCase()}`; }
export function autorizarRevelador(slug: string, token: string, hash = process.env[nombreHashRevelador(slug)]): boolean {
 const coincide = compararHash(hash && /^[a-f0-9]{64}$/.test(hash) ? hash : "0".repeat(64),hashToken(token));
 return Boolean(hash && token.length >= 64 && token.length <= 256 && coincide);
}
export const responderRevelacion = (body: unknown, status = 200) => Response.json(body,{status,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"}});
export async function manejarEstado(slug: string) {
 try { if(!buscarEvento(slug)) return responderRevelacion({error:"not_found"},404); return responderRevelacion(await obtenerRepositorio().estadoRevelacion(slug)); }
 catch { return responderRevelacion({error:"unavailable"},503); }
}
export async function manejarRevelacion(request: Request, slug: string) {
 try {
  if(!buscarEvento(slug)) return responderRevelacion({error:"not_found"},404);
  const token = request.headers.get("X-Reveal-Token") ?? "";
  if(!autorizarRevelador(slug,token)) return responderRevelacion({error:"forbidden"},403);
  const texto = await request.text();
  if(texto.length > 1024) return responderRevelacion({error:"invalid_input"},400);
  let body: unknown; try { body = JSON.parse(texto); } catch { return responderRevelacion({error:"invalid_input"},400); }
  const datos = esquema.safeParse(body);
  if(!datos.success) return responderRevelacion({error:"invalid_input"},400);
  const repo = obtenerRepositorio();
  if(datos.data.accion === "guardar") await repo.guardarGenero(slug,datos.data.gender); else await repo.revelar(slug);
  return responderRevelacion({saved:true});
 } catch (error) { return error instanceof ErrorDatos ? responderRevelacion({error:"not_available"},409) : responderRevelacion({error:"unavailable"},503); }
}
