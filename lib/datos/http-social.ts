import "server-only";
import { buscarEvento } from "@/lib/eventos";
import { obtenerRepositorio } from ".";
import { encuestaAbierta } from "./muro-encuesta";
import { esquemaVoto } from "./validacion";
import { ErrorDatos } from "./tipos";
import { hashDispositivo } from "./seguridad";
const responder = (body: unknown, status = 200) => Response.json(body, {status, headers:{"Cache-Control":"no-store"}});
export async function manejarMuro(slug: string) {
 try {
  if (!buscarEvento(slug)) return responder({error:"not_found"},404);
  return responder(await obtenerRepositorio().listarMuro(slug));
 } catch { return responder({error:"server_error"},500); }
}
export async function manejarEncuesta(request: Request, slug: string) {
 try {
  const evento = buscarEvento(slug);
  if (!evento) return responder({error:"not_found"},404);
  if (!encuestaAbierta(evento,(await obtenerRepositorio().estadoRevelacion(slug)).revealed)) return responder({error:"poll_closed"},409);
  const contenido = await request.text();
  if (contenido.length > 4096) return responder({error:"invalid_input"},400);
  let body: unknown;
  try { body = JSON.parse(contenido); } catch { return responder({error:"invalid_input"},400); }
  const datos = esquemaVoto.safeParse(body);
  if (!datos.success) return responder({error:"invalid_input"},400);
  return responder(await obtenerRepositorio().votar(slug,hashDispositivo(datos.data.deviceId),datos.data.guess));
 } catch (error) { return error instanceof ErrorDatos && (error.message === "No disponible" || error.message === "Encuesta cerrada") ? responder({error:"poll_closed"},409) : responder({error:"server_error"},500); }
}
