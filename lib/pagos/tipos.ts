import "server-only";
import type { MetodoPago } from "@/lib/datos/tipos";

export type NombrePasarela = MetodoPago | "simulada";

export type SolicitudPago = {
  pagoId: string;
  monto: number;
  moneda: "USD";
  descripcion: string;
  urlRetorno: string;
  urlCancelacion: string;
  /** Solo la pasarela simulada: dónde está su página de pago. */
  urlPasarelaSimulada?: string;
};
export type PagoCreado = { referencia?: string; urlPago: string };

/** Evento ya verificado y normalizado: lo único que el resto de la app entiende de una pasarela. */
export type EventoPago = {
  tipo: "pagado" | "fallido" | "cancelado";
  /** Id interno del pago (custom_id / clientTransactionId), si el evento lo trae. */
  pagoId?: string;
  referencia?: string;
  monto?: number;
  moneda?: string;
  idEvento: string;
};
export type EstadoPasarela = "aprobado" | "pendiente" | "rechazado" | "cancelado";
export type PeticionWebhook = { cuerpo: string; encabezados: Headers; url: URL };

/** La firma o la autenticidad del evento no pudo verificarse. */
export class ErrorFirma extends Error {}
/** La pasarela no respondió como se esperaba (red, credenciales, formato). Mensaje sin datos sensibles. */
export class ErrorPasarela extends Error {}

export interface Pasarela {
  readonly nombre: NombrePasarela;
  /** false si faltan credenciales: la UI la muestra como "Próximamente". */
  disponible(): boolean;
  crearPago(solicitud: SolicitudPago): Promise<PagoCreado>;
  /** Verifica la autenticidad en servidor. Lanza ErrorFirma si no es válido; null si el evento no interesa. */
  verificarWebhook(peticion: PeticionWebhook): Promise<EventoPago | null>;
  /** Consulta de solo lectura del estado en la pasarela (diagnóstico); no confirma pagos. */
  consultarEstado?(referencia: string): Promise<EstadoPasarela>;
  /** Paso del retorno del navegador que NO confirma el pago (p. ej. capturar la orden aprobada de PayPal). */
  alRetornar?(referencia: string, pagoId: string): Promise<void>;
}
