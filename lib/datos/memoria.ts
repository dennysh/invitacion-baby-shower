import "server-only";
import { generarAgradecimiento } from "@/lib/diccionarios";
import { esquemaMensaje } from "./validacion";
import { prepararMuro, calcularPorcentajes } from "./muro-encuesta";
import type { Guess } from "./tipos";
import { calcularEstadoRegalo } from "./estado";
import { randomUUID } from "node:crypto";
import { compararHash } from "./seguridad";
import { ErrorDatos, type Repositorio, type Reserva, type Rsvp, type Aporte, type Contribucion, type Pago } from "./tipos";
import { totalAportado, validarCreacionPago } from "./pagos-reglas";
export function crearRepositorioMemoria({ ahora = () => new Date(), aportes = [], contribuciones = [], aleatorio = Math.random }: { ahora?: () => Date; aportes?: Aporte[]; contribuciones?: Contribucion[]; aleatorio?: () => number } = {}): Repositorio {
 const reservas: Reserva[] = [];
 const rsvps: { event_slug: string; datos: Rsvp; created_at: string }[] = [];
 const contributions: (Aporte & { id?: string; reservation_id?: string; payment_id?: string; guest_name?: string; method?: string; thank_you_message?: string })[] = [...aportes, ...contribuciones].map(a => ({...a}));
 const votos = new Map<string, Guess>();
 const revelaciones = new Map<string, {gender: "boy" | "girl"; revealed_at: string | null}>();
 const resultado = (slug: string) => { const valores = [...votos].filter(([k]) => k.startsWith(`${slug}:`)).map(([,v]) => v); return calcularPorcentajes(valores.filter(v => v === "nino").length,valores.filter(v => v === "nina").length); };
 const precios = new Map<string, number>();
 const pagos: Pago[] = [];
 return {
  async estadoRevelacion(slug) { const r = revelaciones.get(slug); return r?.revealed_at ? {revealed:true,gender:r.gender,resultado:resultado(slug)} : {revealed:false}; },
  async guardarGenero(slug, gender) { if(revelaciones.get(slug)?.revealed_at) throw new ErrorDatos("No disponible"); revelaciones.set(slug,{gender,revealed_at:null}); },
  async revelar(slug) { const r = revelaciones.get(slug); if(!r || r.revealed_at) throw new ErrorDatos("No disponible"); r.revealed_at = ahora().toISOString(); },
  async listarMuro(slug) { return prepararMuro(contributions.filter(c => c.event_slug === slug && c.guest_name).map(c => ({nombre:c.guest_name!,mensaje:c.thank_you_message ?? generarAgradecimiento(c.guest_name!)})), aleatorio); },
  async actualizarMensaje(id, texto) {
   const mensaje = esquemaMensaje.safeParse(texto);
   const c = contributions.find(c => c.id === id);
   if (!mensaje.success || !c) throw new ErrorDatos("Mensaje no disponible");
   c.thank_you_message = mensaje.data;
  },
  async votar(slug, deviceHash, guess) {
   if (revelaciones.get(slug)?.revealed_at) throw new ErrorDatos("Encuesta cerrada");
   votos.set(`${slug}:${deviceHash}`, guess);
   const valores = [...votos].filter(([clave]) => clave.startsWith(`${slug}:`)).map(([,valor]) => valor);
   return calcularPorcentajes(valores.filter(v => v === "nino").length, valores.filter(v => v === "nina").length);
  },
  async guardarRsvp(slug, datos) { rsvps.push({event_slug:slug, datos:{...datos}, created_at:ahora().toISOString()}); },
  async listarRegalos(slug, catalogo) {
   const delEvento = contributions.filter(a => a.event_slug === slug);
   return catalogo.map(g => { const aportado = g.tipo === "producto" ? totalAportado(delEvento, g.id) : 0; return {...g, ...(aportado > 0 ? {aportado} : {}), estado: calcularEstadoRegalo(g, reservas.filter(r => r.event_slug === slug), delEvento, ahora())}; });
  },
  async reservar(slug, regalo, nombre, hash) {
   const estado = calcularEstadoRegalo(regalo, reservas.filter(r => r.event_slug === slug), contributions.filter(a => a.event_slug === slug), ahora());
   if (regalo.tipo !== "producto" || estado === "reservado" || estado === "completado" || estado === "parcialmente financiado") throw new ErrorDatos("No disponible");
   if (pagos.some(p => p.event_slug === slug && p.gift_id === regalo.id && p.status === "pending" && Date.parse(p.created_at) > ahora().getTime() - 30 * 60_000)) throw new ErrorDatos("No disponible");
   const reserva: Reserva = {id:randomUUID(),event_slug:slug,gift_id:regalo.id,guest_name:nombre,token_hash:hash,expires_at:new Date(ahora().getTime()+86400000).toISOString(),status:"activa"};
   reservas.push(reserva); precios.set(reserva.id, regalo.precio); return {...reserva};
  },
  async reservaVigente(slug, id, hash) {
   const r = reservas.find(r => r.id === id && r.event_slug === slug);
   return !!r && compararHash(r.token_hash, hash) && r.status === "activa" && new Date(r.expires_at) > ahora();
  },
  async cambiarReserva(slug, id, hash, accion, lang = "es") {
   const r = reservas.find(r => r.id === id && r.event_slug === slug);
   if (!r || !compararHash(r.token_hash, hash) || r.status !== "activa" || new Date(r.expires_at) <= ahora()) throw new ErrorDatos("Reserva no disponible");
   r.status = accion === "enviado" ? "completada" : "cancelada";
   if (accion === "enviado") contributions.push({id:randomUUID(),thank_you_message:generarAgradecimiento(r.guest_name,lang),reservation_id:id,event_slug:slug,gift_id:r.gift_id,guest_name:r.guest_name,amount:precios.get(id)!,method:"amazon_gift_card"});
  },
  async crearPago(slug, regalo, datos) {
   // Sin awaits entre la validación y el alta: no hay carreras entre peticiones concurrentes.
   const delEvento = contributions.filter(a => a.event_slug === slug);
   const reservado = reservas.some(r => r.event_slug === slug && r.gift_id === regalo.id && (r.status === "completada" || r.status === "activa" && new Date(r.expires_at) > ahora()));
   validarCreacionPago(regalo, datos.monto, totalAportado(delEvento, regalo.id), reservado);
   const instante = ahora().toISOString();
   const pago: Pago = {id:randomUUID(),event_slug:slug,gift_id:regalo.id,guest_name:datos.nombre,amount:datos.monto,currency:"USD",provider:datos.proveedor,provider_ref:null,message:datos.mensaje ?? null,lang:datos.lang,status:"pending",created_at:instante,updated_at:instante};
   pagos.push(pago); return {...pago};
  },
  async obtenerPago(id) { const p = pagos.find(p => p.id === id); return p ? {...p} : null; },
  async buscarPagoPorReferencia(proveedor, referencia) { const p = pagos.find(p => p.provider === proveedor && p.provider_ref === referencia); return p ? {...p} : null; },
  async asignarReferenciaPago(id, referencia) {
   const p = pagos.find(p => p.id === id);
   if (!p || p.provider_ref !== null && p.provider_ref !== referencia || pagos.some(o => o.id !== id && o.provider === p.provider && o.provider_ref === referencia)) throw new ErrorDatos("No disponible");
   p.provider_ref = referencia; p.updated_at = ahora().toISOString();
  },
  async cerrarPago(id, estado) { const p = pagos.find(p => p.id === id); if (p?.status === "pending") { p.status = estado; p.updated_at = ahora().toISOString(); } },
  async confirmarPago(id, confirmacion) {
   const p = pagos.find(p => p.id === id);
   if (!p) throw new ErrorDatos("No disponible");
   if (p.status === "cancelled" || p.status === "failed") throw new ErrorDatos("Estado terminal");
   if (p.provider_ref !== null && p.provider_ref !== confirmacion.referencia || confirmacion.referencia && pagos.some(o => o.id !== id && o.provider === p.provider && o.provider_ref === confirmacion.referencia)) throw new ErrorDatos("Referencia no coincide");
   if (p.status === "paid") return {nuevo:false};
   if (reservas.some(r => r.event_slug === p.event_slug && r.gift_id === p.gift_id && (r.status === "completada" || r.status === "activa" && new Date(r.expires_at) > ahora()))) throw new ErrorDatos("No disponible");
   if (confirmacion.moneda !== p.currency || Math.round(confirmacion.monto * 100) !== Math.round(p.amount * 100)) throw new ErrorDatos("Monto no coincide");
   p.status = "paid"; p.updated_at = ahora().toISOString();
   if (confirmacion.referencia && !p.provider_ref) p.provider_ref = confirmacion.referencia;
   contributions.push({id:randomUUID(),payment_id:p.id,thank_you_message:generarAgradecimiento(p.guest_name,p.lang),event_slug:p.event_slug,gift_id:p.gift_id,guest_name:p.guest_name,amount:p.amount,method:p.provider});
   return {nuevo:true};
  }
 };
}
