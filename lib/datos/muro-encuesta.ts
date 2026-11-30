import "server-only";
import type { Evento } from "@/lib/esquema-evento";
import type { EntradaMuro, ResultadoEncuesta } from "./tipos";
export function barajar<T>(lista: readonly T[], aleatorio = Math.random): T[] {
 const copia = [...lista];
 for (let i = copia.length - 1; i > 0; i--) {
  const j = Math.floor(aleatorio() * (i + 1));
  [copia[i], copia[j]] = [copia[j], copia[i]];
 }
 return copia;
}
export function prepararMuro(filas: readonly EntradaMuro[], aleatorio = Math.random): EntradaMuro[] {
 const nombres = new Set<string>();
 return barajar(filas.filter(fila => {
  if (nombres.has(fila.nombre)) return false;
  nombres.add(fila.nombre); return true;
 }).map(({nombre,mensaje}) => ({nombre,mensaje})), aleatorio);
}
export function calcularPorcentajes(nino: number, nina: number): ResultadoEncuesta {
 const total = nino + nina;
 const porcentaje = total ? Math.round(nino / total * 100) : 0;
 return {nino:porcentaje, nina:total ? 100-porcentaje : 0, total};
}
export function encuestaAbierta(evento: Evento, revelado = false): boolean { void evento; return !revelado; }
