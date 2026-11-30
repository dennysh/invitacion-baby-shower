import "server-only";
import type { Evento } from "@/lib/esquema-evento";

/** Nombre de la variable de entorno del servidor con la dirección: ENTREGA_DIRECCION_<SLUG_EN_MAYÚSCULAS_CON_GUIONES_BAJOS>. */
export function variableDireccion(slug: string) { return `ENTREGA_DIRECCION_${slug.toUpperCase().replace(/-/g, "_")}`; }

/**
 * Dirección de entrega, solo si el evento está en modo "direccion". Sale de la variable de entorno del servidor o, si no existe,
 * del campo `entrega.direccion` de la configuración. Solo se llama desde respuestas que ya validaron una reserva.
 */
export function direccionEntrega(evento: Evento): string | undefined {
  if (evento.entrega?.modo !== "direccion") return undefined;
  const valor = (process.env[variableDireccion(evento.slug)] ?? "").trim() || evento.entrega.direccion;
  return valor ? valor.slice(0, 300) : undefined;
}
