import "server-only";
import type { Regalo } from "@/lib/esquema-evento";
import { ErrorDatos, LIMITES_EFECTIVO, type Aporte } from "./tipos";

/** Redondea a centavos para evitar errores de coma flotante al sumar dinero. */
export const redondear = (valor: number) => Math.round(valor * 100) / 100;

export function totalAportado(aportes: Pick<Aporte, "gift_id" | "amount">[], giftId: string): number {
  return redondear(aportes.filter(a => a.gift_id === giftId).reduce((total, a) => total + Number(a.amount), 0));
}

/** Lo que falta para completar un producto (nunca negativo). El efectivo no tiene tope por producto. */
export function faltante(regalo: Regalo, aportado: number): number {
  return Math.max(0, redondear(regalo.precio - aportado));
}

/**
 * Reglas de monto del servidor. `reservado` es una reserva activa vigente o completada.
 * Debe coincidir con la función SQL `crear_pago` de 0004_pagos.sql.
 */
export function validarCreacionPago(regalo: Regalo, monto: number, aportado: number, reservado: boolean): void {
  if (!Number.isFinite(monto) || redondear(monto) !== monto || monto <= 0) throw new ErrorDatos("No disponible");
  if (regalo.tipo === "efectivo") {
    if (monto < LIMITES_EFECTIVO.min || monto > LIMITES_EFECTIVO.max) throw new ErrorDatos("No disponible");
    return;
  }
  const falta = faltante(regalo, aportado);
  if (reservado || falta <= 0 || monto > falta || monto < Math.min(1, falta)) throw new ErrorDatos("No disponible");
}
