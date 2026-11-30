// Utilidades compartidas por las pruebas del encargo 02 (no es un archivo de pruebas).
import { buscarEvento } from "@/lib/eventos";
import type { Regalo } from "@/lib/esquema-evento";

export const CARTA = "ana-y-leo-carta";
export const CAJITA = "ana-y-leo-cajita";

export function evento(slug = CARTA) {
  const hallado = buscarEvento(slug);
  if (!hallado) throw new Error(`El evento ${slug} no existe`);
  return hallado;
}

export function regalo(id: string, slug = CARTA): Regalo {
  const hallado = evento(slug).regalos.find((g) => g.id === id);
  if (!hallado) throw new Error(`El regalo ${id} no existe en ${slug}`);
  return hallado;
}

/** Reloj simulado: el repositorio en memoria lee `ahora()` en cada operación. */
export function reloj(inicio = "2027-03-01T12:00:00.000Z") {
  let instante = new Date(inicio).getTime();
  return {
    ahora: () => new Date(instante),
    avanzar(ms: number) {
      instante += ms;
    },
  };
}

export function solicitud(cuerpo: unknown, crudo?: string): Request {
  return new Request("http://localhost/api/eventos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: crudo ?? JSON.stringify(cuerpo),
  });
}

export async function leer(respuesta: Response) {
  return { status: respuesta.status, cuerpo: (await respuesta.json()) as Record<string, unknown> };
}
