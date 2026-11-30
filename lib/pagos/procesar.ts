import "server-only";
import { ErrorDatos, type Pago, type Repositorio } from "@/lib/datos/tipos";
import type { EventoPago, Pasarela } from "./tipos";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Único punto donde un pago pasa a `paid`. Recibe solo eventos ya verificados por la pasarela.
 * Idempotente: repetir el mismo evento no crea otra contribución (lo garantiza `confirmarPago`).
 */
export async function procesarEvento(repo: Repositorio, pasarela: Pasarela, evento: EventoPago): Promise<"procesado" | "duplicado" | "ignorado"> {
  let pago: Pago | null = null;
  if (evento.pagoId && UUID.test(evento.pagoId)) pago = await repo.obtenerPago(evento.pagoId);
  if (!pago && evento.referencia && pasarela.nombre !== "simulada") pago = await repo.buscarPagoPorReferencia(pasarela.nombre, evento.referencia);
  if (!pago || pasarela.nombre !== "simulada" && pago.provider !== pasarela.nombre) return "ignorado";
  if (pago.status === "cancelled" || pago.status === "failed") return "ignorado";
  if (evento.tipo !== "pagado") { await repo.cerrarPago(pago.id, evento.tipo === "fallido" ? "failed" : "cancelled"); return "procesado"; }
  if (evento.monto === undefined || !evento.moneda) throw new ErrorDatos("Monto no coincide");
  const { nuevo } = await repo.confirmarPago(pago.id, { monto: evento.monto, moneda: evento.moneda, referencia: evento.referencia });
  return nuevo ? "procesado" : "duplicado";
}
