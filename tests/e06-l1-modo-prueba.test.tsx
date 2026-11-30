import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import robots from "@/app/robots";
import IdiomaLayout from "@/app/[lang]/layout";

vi.mock("server-only", () => ({}));
vi.mock("next/font/google", () => ({
  Baskervville: () => ({ variable: "font-baskervville" }),
  Source_Sans_3: () => ({ variable: "font-source-sans" }),
}));
vi.mock("next/font/local", () => ({
  default: () => ({ variable: "font-local" }),
}));

// Sin contexto de Workers (next dev/start), getCloudflareContext falla y se usa process.env.
// Con `contexto.fallo = false` simulamos el binding runtime de Workers.
const contexto = vi.hoisted(() => ({ fallo: true, env: {} as Record<string, unknown> }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: async () => {
    if (contexto.fallo) throw new Error("Sin contexto de Workers");
    return { env: contexto.env };
  },
}));

const BANDA_ES = "Versión de prueba: los datos no se guardan";
const BANDA_EN = "Test version: data is not saved";
const META_NOINDEX = /<meta name="robots" content="noindex"\s*\/?>/;

async function renderizarLayout(lang: "es" | "en" = "es"): Promise<string> {
  const elemento = await IdiomaLayout({ children: <main>Contenido</main>, params: Promise.resolve({ lang }) });
  return renderToStaticMarkup(elemento);
}

describe("L1 · SITE_MODE=prueba: banda, noindex y robots.txt restrictivo", () => {
  const original = process.env.SITE_MODE;

  beforeEach(() => {
    contexto.fallo = true;
    contexto.env = {};
    delete process.env.SITE_MODE;
  });

  afterEach(() => {
    if (original === undefined) delete process.env.SITE_MODE;
    else process.env.SITE_MODE = original;
  });

  describe("con SITE_MODE=prueba", () => {
    beforeEach(() => {
      process.env.SITE_MODE = "prueba";
    });

    it("muestra la banda discreta con el aviso en español", async () => {
      const html = await renderizarLayout("es");
      expect(html).toContain('class="aviso-prueba"');
      expect(html).toContain('role="status"');
      expect(html).toContain(BANDA_ES);
    });

    it("muestra el aviso en inglés cuando la ruta es /en", async () => {
      const html = await renderizarLayout("en");
      expect(html).toContain(BANDA_EN);
      expect(html).not.toContain(BANDA_ES);
    });

    it("añade <meta name=\"robots\" content=\"noindex\"> dentro de <head>", async () => {
      const html = await renderizarLayout("es");
      expect(html).toMatch(META_NOINDEX);
      expect(html.indexOf("<head>")).toBeGreaterThan(-1);
      expect(html.indexOf("<head>")).toBeLessThan(html.indexOf("<meta name=\"robots\""));
      expect(html.indexOf("<meta name=\"robots\"")).toBeLessThan(html.indexOf("</head>"));
    });

    it("robots.txt bloquea todo el sitio: userAgent * y disallow /", async () => {
      expect(await robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
    });
  });

  describe("sin SITE_MODE", () => {
    it("no muestra la banda ni el aviso", async () => {
      const html = await renderizarLayout("es");
      expect(html).not.toContain("aviso-prueba");
      expect(html).not.toContain(BANDA_ES);
      expect(html).not.toContain(BANDA_EN);
      expect(html).toContain("Contenido");
    });

    it("no añade noindex", async () => {
      const html = await renderizarLayout("es");
      expect(html).not.toMatch(/name="robots"/);
      expect(html).not.toMatch(/noindex/);
    });

    it("robots.txt permite el sitio (no hay Disallow: /)", async () => {
      expect(await robots()).toEqual({ rules: { userAgent: "*", allow: "/" } });
    });
  });

  describe("otros valores de SITE_MODE no activan el modo de prueba", () => {
    it.each(["", "PRUEBA", "produccion", " prueba", "prueba "])("SITE_MODE=%j", async (valor) => {
      process.env.SITE_MODE = valor;
      const html = await renderizarLayout("es");
      expect(html).not.toContain("aviso-prueba");
      expect(html).not.toMatch(/name="robots"/);
      expect(await robots()).toEqual({ rules: { userAgent: "*", allow: "/" } });
    });
  });

  describe("el binding runtime de Workers tiene prioridad sobre process.env", () => {
    it("binding SITE_MODE=prueba activa el modo aunque process.env no lo tenga", async () => {
      contexto.fallo = false;
      contexto.env = { SITE_MODE: "prueba" };
      const html = await renderizarLayout("es");
      expect(html).toContain(BANDA_ES);
      expect(html).toMatch(META_NOINDEX);
      expect(await robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
    });

    it("binding con otro valor desactiva el modo aunque process.env diga prueba", async () => {
      process.env.SITE_MODE = "prueba";
      contexto.fallo = false;
      contexto.env = { SITE_MODE: "produccion" };
      const html = await renderizarLayout("es");
      expect(html).not.toContain("aviso-prueba");
      expect(await robots()).toEqual({ rules: { userAgent: "*", allow: "/" } });
    });
  });
});
