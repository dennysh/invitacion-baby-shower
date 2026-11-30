import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";
import { aplicarCabecerasSeguridad, cabecerasSeguridad, politicaContenido } from "@/lib/cabeceras-seguridad";

/** Separa la CSP en directivas: nombre → lista de fuentes. */
function directivas(politica: string): Map<string, string[]> {
  const mapa = new Map<string, string[]>();
  for (const parte of politica.split(";")) {
    const [nombre, ...fuentes] = parte.trim().split(/\s+/);
    if (nombre) mapa.set(nombre, fuentes);
  }
  return mapa;
}

const csp = directivas(cabecerasSeguridad["Content-Security-Policy"]);

describe("L2 · cabeceras de seguridad definidas", () => {
  it("define todas las cabeceras requeridas con valor no vacío", () => {
    for (const nombre of [
      "Content-Security-Policy",
      "Strict-Transport-Security",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
    ]) {
      expect(cabecerasSeguridad[nombre], nombre).toBeTypeOf("string");
      expect(cabecerasSeguridad[nombre].trim(), nombre).not.toBe("");
    }
  });

  it("ningún valor contiene saltos de línea (cabecera inválida)", () => {
    for (const valor of Object.values(cabecerasSeguridad)) expect(valor).not.toMatch(/[\r\n]/);
  });

  it("HSTS: al menos un año, includeSubDomains", () => {
    const hsts = cabecerasSeguridad["Strict-Transport-Security"];
    const edad = Number(/max-age=(\d+)/.exec(hsts)?.[1] ?? 0);
    expect(edad).toBeGreaterThanOrEqual(31536000);
    expect(hsts).toContain("includeSubDomains");
  });

  it("X-Content-Type-Options: nosniff", () => {
    expect(cabecerasSeguridad["X-Content-Type-Options"]).toBe("nosniff");
  });

  it("Permissions-Policy desactiva cámara, micrófono, geolocalización y pagos", () => {
    const permisos = cabecerasSeguridad["Permissions-Policy"];
    for (const funcion of ["camera=()", "microphone=()", "geolocation=()", "payment=()"]) {
      expect(permisos).toContain(funcion);
    }
  });
});

describe("L2 · CSP", () => {
  it("no permite unsafe-eval en ninguna directiva", () => {
    expect(politicaContenido).not.toContain("unsafe-eval");
    expect(csp.get("script-src")).not.toContain("'unsafe-eval'");
  });

  it("frame-ancestors 'none' (nadie puede enmarcar el sitio)", () => {
    expect(csp.get("frame-ancestors")).toEqual(["'none'"]);
  });

  it("default-src, base-uri, form-action y object-src restringidos", () => {
    expect(csp.get("default-src")).toEqual(["'self'"]);
    expect(csp.get("base-uri")).toEqual(["'self'"]);
    expect(csp.get("form-action")).toEqual(["'self'"]);
    expect(csp.get("object-src")).toEqual(["'none'"]);
  });

  it("el video solo se carga desde youtube-nocookie.com en frame-src", () => {
    expect(csp.get("frame-src")).toEqual(["https://www.youtube-nocookie.com"]);
  });

  it("la miniatura del video solo sale de i.ytimg.com además de lo propio", () => {
    expect(csp.get("img-src")).toEqual(["'self'", "data:", "blob:", "https://i.ytimg.com"]);
  });

  it("no hay comodines ni esquemas abiertos (*, http:, https:) en ninguna directiva", () => {
    const abiertos = ["*", "http:", "https:"];
    for (const [nombre, fuentes] of csp) {
      for (const abierto of abiertos) expect(fuentes, nombre).not.toContain(abierto);
    }
  });

  it("connect-src solo 'self' (los pagos se confirman en servidor, no desde el navegador)", () => {
    expect(csp.get("connect-src")).toEqual(["'self'"]);
  });
});

describe("L2 · cabeceras aplicadas a las respuestas", () => {
  it("next.config aplica las mismas cabeceras a todas las rutas (páginas y API)", async () => {
    expect(typeof nextConfig.headers).toBe("function");
    const reglas = await nextConfig.headers?.();
    const regla = reglas?.find((r) => r.source === "/:path*");
    expect(regla, "regla /:path*").toBeDefined();
    expect(regla?.has, "sin condiciones has").toBeUndefined();
    expect(regla?.missing, "sin condiciones missing").toBeUndefined();
    const aplicadas = Object.fromEntries((regla?.headers ?? []).map((h) => [h.key, h.value]));
    expect(aplicadas).toEqual(cabecerasSeguridad);
  });

  it("aplicarCabecerasSeguridad escribe todas las cabeceras en un Headers", () => {
    const headers = new Headers();
    aplicarCabecerasSeguridad(headers);
    for (const [nombre, valor] of Object.entries(cabecerasSeguridad)) {
      expect(headers.get(nombre)).toBe(valor);
    }
  });

  it("aplicarCabecerasSeguridad sobrescribe valores previos", () => {
    const headers = new Headers({ "X-Content-Type-Options": "nada" });
    aplicarCabecerasSeguridad(headers);
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});
