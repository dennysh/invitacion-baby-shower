import "server-only";
import type { MetodoPago } from "@/lib/datos/tipos";
import { pasarelaPaypal } from "./paypal";
import { pasarelaPayphone } from "./payphone";
import { pasarelaSimulada } from "./simulada";
import type { Pasarela } from "./tipos";

const METODOS: MetodoPago[] = ["paypal", "payphone"];

export const modoSimulada = () => process.env.PAYMENTS_PROVIDER === "simulada";

/**
 * PAYMENTS_PROVIDER vacío = pasarelas reales (cada una activa solo si tiene sus credenciales).
 * `simulada` = solo desarrollo; con NODE_ENV=production la app no arranca (instrumentation.ts).
 */
export function validarPagos(): void {
  const valor = process.env.PAYMENTS_PROVIDER;
  if (valor && valor !== "simulada") throw new Error("PAYMENTS_PROVIDER debe estar vacío o ser simulada");
  if (valor === "simulada" && process.env.NODE_ENV === "production") throw new Error("PAYMENTS_PROVIDER=simulada no está permitido en producción");
}

/** Pasarela que atiende un método de pago; con la simulada activa, ambos métodos pasan por ella. */
export function pasarelaDeMetodo(metodo: MetodoPago): Pasarela | null {
  validarPagos();
  const p = modoSimulada() ? pasarelaSimulada : metodo === "paypal" ? pasarelaPaypal : pasarelaPayphone;
  return p.disponible() ? p : null;
}

export function proveedoresDisponibles(): MetodoPago[] {
  return METODOS.filter(m => pasarelaDeMetodo(m) !== null);
}

/** Pasarela que firma el webhook de la ruta /api/pagos/webhook/[nombre]. */
export function pasarelaDeWebhook(nombre: string): Pasarela | null {
  validarPagos();
  const p = modoSimulada() ? (nombre === "simulada" ? pasarelaSimulada : null) : nombre === "paypal" ? pasarelaPaypal : nombre === "payphone" ? pasarelaPayphone : null;
  return p?.disponible() ? p : null;
}
