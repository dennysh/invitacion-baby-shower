// Utilidades de las pruebas de revelación del encargo 04 (no es un archivo de pruebas).
// Todos los tokens y dispositivos son sintéticos; nunca se escriben en disco ni se imprimen.
import { nombreHashRevelador } from "@/lib/datos/revelacion";
import { hashToken } from "@/lib/datos/seguridad";
import { CARTA } from "./soporte-regalos";

export const TOKEN_CARTA = "1f".repeat(32);
export const TOKEN_CAJITA = "2e".repeat(32);
export const TOKEN_AJENO = "3d".repeat(32);

export const dispositivo = (n: number) => `dispositivo-sintetico-${String(n).padStart(3, "0")}`;

/** Fija REVEAL_TOKEN_HASH_* con el hash de cada token. Devuelve la función que restaura el entorno. */
export function configurarTokens(tokens: Record<string, string>): () => void {
  const anteriores = new Map<string, string | undefined>();
  for (const [slug, token] of Object.entries(tokens)) {
    const nombre = nombreHashRevelador(slug);
    anteriores.set(nombre, process.env[nombre]);
    process.env[nombre] = hashToken(token);
  }
  return () => {
    for (const [nombre, valor] of anteriores) {
      if (valor === undefined) delete process.env[nombre];
      else process.env[nombre] = valor;
    }
  };
}

export function peticionRevelar(cuerpo: unknown, token?: string): Request {
  const cabeceras: Record<string, string> = { "content-type": "application/json" };
  if (token !== undefined) cabeceras["X-Reveal-Token"] = token;
  return new Request(`http://localhost/api/eventos/${CARTA}/revelar`, {
    method: "POST",
    headers: cabeceras,
    body: JSON.stringify(cuerpo),
  });
}

/** Lee la respuesta conservando el texto crudo, para comprobar lo que realmente sale por la red. */
export async function leerCrudo(respuesta: Response) {
  const texto = await respuesta.text();
  return {
    status: respuesta.status,
    texto,
    cuerpo: (texto ? JSON.parse(texto) : {}) as Record<string, unknown>,
  };
}
