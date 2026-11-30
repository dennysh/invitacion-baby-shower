import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/** Lee primero el binding runtime de Workers; process.env sirve para Next local. */
export async function esSitioPrueba(): Promise<boolean> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const mode = (env as typeof env & { SITE_MODE?: unknown }).SITE_MODE;
    if (typeof mode === "string") return mode === "prueba";
  } catch {
    // next dev/start no dispone del contexto Workers.
  }
  return process.env.SITE_MODE === "prueba";
}
