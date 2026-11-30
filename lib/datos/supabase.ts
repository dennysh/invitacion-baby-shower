import "server-only";
import { generarAgradecimiento } from "@/lib/diccionarios";
import { prepararMuro, calcularPorcentajes } from "./muro-encuesta";
import { esquemaMensaje } from "./validacion";
import { calcularEstadoRegalo } from "./estado";
import { createClient } from "@supabase/supabase-js";
import { compararHash } from "./seguridad";
import { ErrorDatos, type Pago, type Repositorio, type Reserva } from "./tipos";
import { totalAportado } from "./pagos-reglas";
type FilaPago = Omit<Pago,"amount"> & { amount: number | string };
const aPago = (f: FilaPago): Pago => ({...f, amount:Number(f.amount)});
export function crearRepositorioSupabase(url: string, clave: string, ahora = () => new Date()): Repositorio {
 const db = createClient(url, clave, {auth:{persistSession:false,autoRefreshToken:false}});
 return {
  async estadoRevelacion(slug) {
   const {data,error} = await db.from("reveals").select("gender").eq("event_slug",slug).not("revealed_at","is",null).maybeSingle();
   if(error) throw new Error("No disponible");
   if(!data) return {revealed:false};
   const votos = await db.rpc("contar_votos",{p_event_slug:slug});
   if(votos.error || !votos.data?.[0] || (data.gender !== "boy" && data.gender !== "girl")) throw new Error("No disponible");
   return {revealed:true,gender:data.gender,resultado:calcularPorcentajes(Number(votos.data[0].nino),Number(votos.data[0].nina))};
  },
  async guardarGenero(slug,gender) { const {error} = await db.rpc("guardar_genero",{p_event_slug:slug,p_gender:gender}); if(error) { if(error.code === "P0001" && error.message === "No disponible") throw new ErrorDatos("No disponible"); throw new Error("No disponible"); } },
  async revelar(slug) { const {error} = await db.rpc("revelar_evento",{p_event_slug:slug}); if(error) { if(error.code === "P0001" && error.message === "No disponible") throw new ErrorDatos("No disponible"); throw new Error("No disponible"); } },
  async listarMuro(slug) {
   const {data,error} = await db.from("contributions").select("guest_name,thank_you_message").eq("event_slug",slug).order("created_at").order("id");
   if(error) throw new ErrorDatos("No se pudo leer");
   return prepararMuro(data.map(c => ({nombre:c.guest_name,mensaje:c.thank_you_message ?? generarAgradecimiento(c.guest_name)})));
  },
  async actualizarMensaje(id,texto) {
   const mensaje = esquemaMensaje.safeParse(texto);
   if(!mensaje.success) throw new ErrorDatos("Mensaje no disponible");
   const {data,error} = await db.from("contributions").update({thank_you_message:mensaje.data}).eq("id",id).select("id").maybeSingle();
   if(error || !data) throw new ErrorDatos("Mensaje no disponible");
  },
  async votar(slug,deviceHash,guess) {
   const {data,error} = await db.rpc("votar_encuesta",{p_event_slug:slug,p_device_hash:deviceHash,p_guess:guess});
   if(error) { if(error.code === "P0001" && (error.message === "Encuesta cerrada" || error.message === "No disponible")) throw new ErrorDatos("No disponible"); throw new Error("No disponible"); }
   if(!data?.[0]) throw new Error("No disponible");
   return calcularPorcentajes(Number(data[0].nino),Number(data[0].nina));
  },
  async guardarRsvp(slug, datos) {
   const {website: _website, ...fila} = datos;
   void _website;
   const {error} = await db.from("rsvps").insert({...fila,event_slug:slug});
   if(error) throw new ErrorDatos("No se pudo guardar");
  },
  async listarRegalos(slug, catalogo) {
   const {data,error} = await db.from("gift_reservations").select("gift_id,status,expires_at").eq("event_slug",slug).in("status",["activa","completada"]);
   if(error) throw new ErrorDatos("No se pudo leer");
   const aportes = await db.from("contributions").select("gift_id,amount").eq("event_slug",slug);
   if(aportes.error) throw new ErrorDatos("No se pudo leer");
   return catalogo.map(g => { const aportado = g.tipo === "producto" ? totalAportado(aportes.data, g.id) : 0; return {...g, ...(aportado > 0 ? {aportado} : {}), estado: calcularEstadoRegalo(g, data, aportes.data, ahora())}; });
  },
  async reservar(slug,g,nombre,hash) {
   if(g.tipo!=="producto") throw new ErrorDatos("No disponible");
   const {data,error} = await db.rpc("reservar_regalo",{p_event_slug:slug,p_gift_id:g.id,p_guest_name:nombre,p_token_hash:hash,p_price:g.precio,p_type:g.tipo});
   if(error || !data?.[0]) throw new ErrorDatos("No disponible");
   return data[0] as Reserva;
  },
  async reservaVigente(slug,id,hash) {
   const {data,error} = await db.from("gift_reservations").select("token_hash,status,expires_at").eq("event_slug",slug).eq("id",id).maybeSingle();
   if(error) throw new ErrorDatos("No se pudo leer");
   return !!data && compararHash(data.token_hash,hash) && data.status === "activa" && new Date(data.expires_at) > ahora();
  },
  async cambiarReserva(slug,id,hash,accion,lang = "es") {
   const {data,error} = await db.from("gift_reservations").select("token_hash,guest_name").eq("event_slug",slug).eq("id",id).maybeSingle();
   if(error || !data || !compararHash(data.token_hash,hash)) throw new ErrorDatos("Reserva no disponible");
   const resultado = await db.rpc("cambiar_reserva",{p_event_slug:slug,p_id:id,p_token_hash:hash,p_accion:accion,p_mensaje:generarAgradecimiento(data.guest_name,lang)});
   if(resultado.error) throw new ErrorDatos("Reserva no disponible");
  },
  async crearPago(slug,g,d) {
   const {data,error} = await db.rpc("crear_pago",{p_event_slug:slug,p_gift_id:g.id,p_guest_name:d.nombre,p_amount:d.monto,p_message:d.mensaje ?? null,p_provider:d.proveedor,p_lang:d.lang,p_price:g.precio,p_type:g.tipo});
   if(error) { if(error.code === "P0001" && error.message === "No disponible") throw new ErrorDatos("No disponible"); throw new Error("No disponible"); }
   if(!data?.[0]) throw new Error("No disponible");
   return aPago(data[0]);
  },
  async obtenerPago(id) {
   const {data,error} = await db.from("payments").select("*").eq("id",id).maybeSingle();
   if(error) throw new Error("No disponible");
   return data ? aPago(data) : null;
  },
  async buscarPagoPorReferencia(proveedor,referencia) {
   const {data,error} = await db.from("payments").select("*").eq("provider",proveedor).eq("provider_ref",referencia).maybeSingle();
   if(error) throw new Error("No disponible");
   return data ? aPago(data) : null;
  },
  async asignarReferenciaPago(id,referencia) {
   const {data,error} = await db.from("payments").update({provider_ref:referencia,updated_at:ahora().toISOString()}).eq("id",id).select("id").maybeSingle();
   if(error || !data) throw new ErrorDatos("No disponible");
  },
  async cerrarPago(id,estado) {
   const {error} = await db.from("payments").update({status:estado,updated_at:ahora().toISOString()}).eq("id",id).eq("status","pending");
   if(error) throw new Error("No disponible");
  },
  async confirmarPago(id,c) {
   const fila = await db.from("payments").select("guest_name,lang").eq("id",id).maybeSingle();
   if(fila.error) throw new Error("No disponible");
   if(!fila.data) throw new ErrorDatos("No disponible");
   const pago = fila.data as Pick<Pago,"guest_name"|"lang">;
   const {data,error} = await db.rpc("confirmar_pago",{p_id:id,p_amount:c.monto,p_currency:c.moneda,p_ref:c.referencia ?? null,p_mensaje:generarAgradecimiento(pago.guest_name,pago.lang)});
   if(error) { if(error.code === "P0001") throw new ErrorDatos("No disponible"); throw new Error("No disponible"); }
   return {nuevo:data === "pagado"};
  }
 };
}
