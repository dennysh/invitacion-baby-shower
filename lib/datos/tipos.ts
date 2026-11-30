import "server-only";
import type { Lang } from "@/lib/diccionarios";
import type { Regalo } from "@/lib/esquema-evento";
export type EstadoRegalo = "disponible" | "reservado" | "parcialmente financiado" | "completado";
export type RegaloPublico = Regalo & { estado: EstadoRegalo; aportado?: number };
export type Rsvp = { nombre: string; asiste: boolean; acompanantes: number; mensaje?: string; website?: string };
export type Aporte = { event_slug: string; gift_id: string; amount: number };
export type Reserva = { id: string; event_slug: string; gift_id: string; guest_name: string; token_hash: string; expires_at: string; status: "activa" | "completada" | "cancelada" };
export type EstadoRevelacion = { revealed: false } | { revealed: true; gender: "boy" | "girl"; resultado: ResultadoEncuesta };
export interface Repositorio {
  estadoRevelacion(slug: string): Promise<EstadoRevelacion>;
  guardarGenero(slug: string, gender: "boy" | "girl"): Promise<void>;
  revelar(slug: string): Promise<void>;
  listarMuro(slug: string): Promise<EntradaMuro[]>;
  actualizarMensaje(id: string, texto: string): Promise<void>;
  votar(slug: string, deviceHash: string, guess: Guess): Promise<ResultadoEncuesta>;
  guardarRsvp(slug: string, datos: Rsvp): Promise<void>;
  listarRegalos(slug: string, catalogo: Regalo[]): Promise<RegaloPublico[]>;
  reservar(slug: string, regalo: Regalo, nombre: string, hash: string): Promise<Reserva>;
  /** ¿El token corresponde a una reserva activa y vigente de ese evento? (no cambia nada). */
  reservaVigente(slug: string, id: string, hash: string): Promise<boolean>;
  cambiarReserva(slug: string, id: string, hash: string, accion: "enviado" | "cancelar", lang?: Lang): Promise<void>;
  /** Crea un pago `pending` tras validar límites, reserva vigente y monto restante (atómico). */
  crearPago(slug: string, regalo: Regalo, datos: DatosPago): Promise<Pago>;
  obtenerPago(id: string): Promise<Pago | null>;
  buscarPagoPorReferencia(proveedor: MetodoPago, referencia: string): Promise<Pago | null>;
  asignarReferenciaPago(id: string, referencia: string): Promise<void>;
  /** Solo cierra pagos `pending`; nunca toca un pago `paid`. */
  cerrarPago(id: string, estado: "failed" | "cancelled"): Promise<void>;
  /** Marca `paid` y crea la contribución en una sola operación; el estado del regalo se recalcula desde las contribuciones. Idempotente. */
  confirmarPago(id: string, confirmacion: { monto: number; moneda: string; referencia?: string }): Promise<{ nuevo: boolean }>;
}
export type MetodoPago = "paypal" | "payphone";
export type EstadoPago = "pending" | "paid" | "failed" | "cancelled";
export type DatosPago = { nombre: string; monto: number; mensaje?: string; proveedor: MetodoPago; lang: Lang };
export type Pago = { id: string; event_slug: string; gift_id: string; guest_name: string; amount: number; currency: "USD"; provider: MetodoPago; provider_ref: string | null; message: string | null; lang: Lang; status: EstadoPago; created_at: string; updated_at: string };
/** Límites del efectivo (USD), fijados en servidor. */
export const LIMITES_EFECTIVO = { min: 5, max: 2000 } as const;
export class ErrorDatos extends Error {}

export type EntradaMuro = { nombre: string; mensaje: string };
export type Guess = "nino" | "nina";
export type ResultadoEncuesta = { nino: number; nina: number; total: number };

export type Contribucion = Aporte & { id: string; guest_name: string; thank_you_message: string; reservation_id?: string; payment_id?: string; method?: string };
