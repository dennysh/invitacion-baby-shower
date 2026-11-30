import "server-only";
import { buscarEvento } from "@/lib/eventos";
import { correoAnfitrion } from "@/content/eventos-privado/anfitriones";
import { obtenerRepositorio, modoDemo } from ".";
import { crearToken, hashToken } from "./seguridad";
import { esquemaRsvp, esquemaReserva, esquemaToken, esquemaEnviado } from "./validacion";
import { ErrorDatos } from "./tipos";
import { pasarelasPublicas } from "@/lib/pagos/http";
import { direccionEntrega } from "@/lib/entrega";
const responder = (body: unknown,status=200) => Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function manejarPeticion(request: Request, params: {slug:string;id?:string}, accion: "listar"|"rsvp"|"reservar"|"enviado"|"cancelar"|"consultar"|"transferencia") {
 try {
  const evento=buscarEvento(params.slug);
  if(!evento) return responder({error:"not_found"},404);
  const repo=obtenerRepositorio();
  if(accion==="listar") return responder({regalos:await repo.listarRegalos(evento.slug,evento.regalos),modoDemo:modoDemo(),pagos:pasarelasPublicas()});
  // Datos de transferencia: no van en el HTML ni en los datos de la página; se piden al tocar "Mostrar datos".
  if(accion==="transferencia") return evento.aportes?.transferencia ? responder({transferencia:evento.aportes.transferencia}) : responder({error:"not_found"},404);
  const contenido=await request.text();
  if(contenido.length>4096) return responder({error:"invalid_input"},400);
  let body: unknown; try { body=JSON.parse(contenido); } catch { return responder({error:"invalid_input"},400); }
  if(accion==="rsvp") {
   const datos=esquemaRsvp.safeParse(body);
   if(!datos.success) return responder({error:"invalid_input"},400);
   await repo.guardarRsvp(evento.slug,datos.data); return responder({ok:true},201);
  }
  if(accion==="reservar") {
   const datos=esquemaReserva.safeParse(body);
   if(!datos.success) return responder({error:"invalid_input"},400);
   const regalo=evento.regalos.find(g=>g.id===params.id);
   if(!regalo || regalo.tipo!=="producto") return responder({error:"not_available"},409);
   const token=crearToken(); const r=await repo.reservar(evento.slug,regalo,datos.data.nombre,hashToken(token));
   const direccion=direccionEntrega(evento);
   return responder({id:r.id,token,vence:r.expires_at,monto:regalo.precio,correo:correoAnfitrion(evento.slug),amazon:"https://www.amazon.com/gift-cards/b?node=2238192011",...(direccion ? {entrega:{modo:"direccion",direccion}} : {})},201);
  }
  const datos=(accion === "enviado" ? esquemaEnviado : esquemaToken).safeParse(body);
  if(!datos.success || !params.id || !/^[a-f0-9-]{36}$/.test(params.id)) return responder({error:"invalid_input"},400);
  if(accion==="consultar") {
   // Solo con una reserva vigente y su token; con cualquier otro token no se devuelve nada.
   if(!await repo.reservaVigente(evento.slug,params.id,hashToken(datos.data.token))) return responder({error:"not_available"},409);
   const direccion=direccionEntrega(evento);
   return responder(direccion ? {entrega:{modo:"direccion",direccion}} : {});
  }
  await repo.cambiarReserva(evento.slug,params.id,hashToken(datos.data.token),accion,"lang" in datos.data ? datos.data.lang as "es" | "en" : "es");
  return responder({ok:true});
 } catch(error) { return responder({error:error instanceof ErrorDatos ? "not_available" : "server_error"},error instanceof ErrorDatos ? 409 : 500); }
}
