import "server-only";
import { createHash } from "node:crypto";
import { firmaValida, hmacHex } from "./firma";
import { ErrorFirma, type EventoPago, type Pasarela } from "./tipos";

/**
 * Pasarela de PRUEBA. Solo existe con PAYMENTS_PROVIDER=simulada y nunca en producción:
 * `config.validarPagos()` impide arrancar y esta clase se niega a operar con NODE_ENV=production.
 * Su "Pagar" llama al mismo webhook interno que las pasarelas reales, firmado con una clave
 * local derivada que jamás sale del servidor.
 */
export const ENCABEZADO_FIRMA_SIMULADA = "x-simulada-firma";

const enProduccion = () => process.env.NODE_ENV === "production";

/** Clave de prueba derivada; no es un secreto real y no sirve fuera de desarrollo. */
function claveLocal(): string {
  return createHash("sha256").update(`eventos-pasarela-simulada-local:${process.env.VOTE_SALT ?? ""}`).digest("hex");
}

export function firmarEventoSimulado(cuerpo: string): string {
  if (enProduccion()) throw new Error("La pasarela simulada no está disponible en producción");
  return hmacHex(claveLocal(), cuerpo);
}

const disponible = () => !enProduccion() && process.env.PAYMENTS_PROVIDER === "simulada";

export const pasarelaSimulada: Pasarela = {
  nombre: "simulada",
  disponible,
  async crearPago(s) {
    if (!disponible() || !s.urlPasarelaSimulada) throw new Error("Pasarela no disponible");
    return { referencia: `sim_${s.pagoId}`, urlPago: s.urlPasarelaSimulada };
  },
  async verificarWebhook({ cuerpo, encabezados }) {
    if (!disponible()) throw new ErrorFirma("Pasarela no disponible");
    if (!firmaValida(claveLocal(), cuerpo, encabezados.get(ENCABEZADO_FIRMA_SIMULADA))) throw new ErrorFirma("Firma inválida");
    let datos: Record<string, unknown>;
    try { datos = JSON.parse(cuerpo); } catch { throw new ErrorFirma("Cuerpo inválido"); }
    const tipo = datos.tipo;
    if ((tipo !== "pagado" && tipo !== "fallido" && tipo !== "cancelado") || typeof datos.idEvento !== "string") throw new ErrorFirma("Cuerpo inválido");
    const evento: EventoPago = { tipo, idEvento: datos.idEvento };
    if (typeof datos.pagoId === "string") evento.pagoId = datos.pagoId;
    if (typeof datos.referencia === "string") evento.referencia = datos.referencia;
    else if (datos.referencia == null && evento.pagoId) evento.referencia = `sim_${evento.pagoId}`;
    if (typeof datos.monto === "number") evento.monto = datos.monto;
    if (typeof datos.moneda === "string") evento.moneda = datos.moneda;
    return evento;
  },
};
