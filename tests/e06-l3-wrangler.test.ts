import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RUTA = path.resolve(import.meta.dirname, "..", "wrangler.jsonc");
const texto = readFileSync(RUTA, "utf8");
const config = JSON.parse(texto) as {
  name?: unknown;
  routes?: unknown;
  vars?: Record<string, unknown>;
  [clave: string]: unknown;
};

const DOMINIO = "babyshower.dennysh.com";

// Nombres que sugieren un secreto. Las variables de este archivo son públicas por definición.
const NOMBRE_SECRETO = /secret|token|password|passwd|pass|key|salt|private|hash|credential|auth|cookie|dsn|sign/i;
// Valores con apariencia de credencial: cadena opaca larga o prefijos típicos de claves.
const VALOR_SECRETO = /[A-Za-z0-9_\-+/=]{32,}|^(sk|pk|rk|whsec|eyJ)[_-]|-----BEGIN /;

describe("L3 · wrangler.jsonc", () => {
  it("es JSON válido", () => {
    expect(() => JSON.parse(texto)).not.toThrow();
  });

  it("el Worker se llama babyshower", () => {
    expect(config.name).toBe("babyshower");
  });

  it("el dominio propio es babyshower.dennysh.com con custom_domain", () => {
    expect(config.routes).toEqual([{ pattern: DOMINIO, custom_domain: true }]);
  });

  it("el patrón de ruta es un host, no una URL", () => {
    const rutas = config.routes as Array<{ pattern: string }>;
    for (const ruta of rutas) expect(ruta.pattern).toMatch(/^[a-z0-9.-]+$/);
  });

  it("vars define la URL pública y el backend de prueba", () => {
    expect(config.vars?.NEXT_PUBLIC_SITE_URL).toBe(`https://${DOMINIO}`);
    expect(config.vars?.DATA_BACKEND).toBe("memoria");
  });

  it("vars no contiene PAYMENTS_PROVIDER (los pagos quedan desactivados en la prueba)", () => {
    expect(config.vars).not.toHaveProperty("PAYMENTS_PROVIDER");
  });

  it("ninguna clave de vars tiene nombre de secreto", () => {
    const claves = Object.keys(config.vars ?? {});
    expect(claves.length).toBeGreaterThan(0);
    for (const clave of claves) expect(clave, clave).not.toMatch(NOMBRE_SECRETO);
  });

  it("ningún valor de vars tiene apariencia de credencial", () => {
    for (const [clave, valor] of Object.entries(config.vars ?? {})) {
      expect(typeof valor === "string" || typeof valor === "number" || typeof valor === "boolean", clave).toBe(true);
      expect(String(valor), clave).not.toMatch(VALOR_SECRETO);
    }
  });

  it("en todo el archivo (no solo vars) no hay claves con nombre de secreto ni cadenas con apariencia de credencial", () => {
    // Cubre cualquier bloque (secrets, env, etc.) que alguien añada más adelante. Se excluye "$schema" (ruta del esquema).
    expect(texto).not.toMatch(/"[^"]*(secret|token|password|salt)[^"]*"\s*:/i);
    const cadenas: string[] = [];
    const recorrer = (valor: unknown, clave = ""): void => {
      if (clave === "$schema") return;
      if (typeof valor === "string") cadenas.push(valor);
      else if (Array.isArray(valor)) valor.forEach((v) => recorrer(v));
      else if (valor && typeof valor === "object") for (const [k, v] of Object.entries(valor)) recorrer(v, k);
    };
    recorrer(config);
    expect(cadenas.length).toBeGreaterThan(0);
    for (const cadena of cadenas) expect(cadena, cadena).not.toMatch(VALOR_SECRETO);
  });
});
