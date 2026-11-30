import "server-only";
import type { Regalo } from "@/lib/esquema-evento";
import type { Aporte, EstadoRegalo } from "./tipos";
type ReservaEstado = { gift_id: string; status: string; expires_at: string };
/** Recibe solamente las filas del evento solicitado. No expone identidad ni credenciales. */
export function calcularEstadoRegalo(regalo: Regalo, reservas: ReservaEstado[], aportes: Pick<Aporte, "gift_id" | "amount">[], ahora: Date): EstadoRegalo {
  if (regalo.tipo === "efectivo") return "disponible";
  const monto = aportes.filter(a => a.gift_id === regalo.id).reduce((total, a) => total + Number(a.amount), 0);
  if (reservas.some(r => r.gift_id === regalo.id && r.status === "completada") || monto > 0 && monto >= regalo.precio) return "completado";
  if (reservas.some(r => r.gift_id === regalo.id && r.status === "activa" && new Date(r.expires_at) > ahora)) return "reservado";
  return monto > 0 ? "parcialmente financiado" : "disponible";
}
