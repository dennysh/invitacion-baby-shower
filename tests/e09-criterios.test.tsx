import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import evento from "@/content/eventos/dennys-y-lisbeth";
import { PaginaInvitacion } from "@/components/pagina-invitacion";
import { esquemaEvento } from "@/lib/esquema-evento";
import eventoReal from "@/content/eventos/dennys-y-lisbeth";
import { diccionariosInvitacionFinal } from "@/lib/diccionario-invitacion-final";
import InvitationPage from "@/app/[lang]/[slug]/page";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_HTTP_ERROR_FALLBACK;404"); } }));
vi.mock("@/lib/eventos", async () => {
  const evento = (await import("@/content/eventos/dennys-y-lisbeth")).default;
  return { eventos: [evento], buscarEvento: (slug: string) => slug === evento.slug ? evento : undefined };
});

const root = path.resolve(import.meta.dirname, "..");
const css = ["components/invitacion-final/invitacion-final.base.css", "components/invitacion-final/invitacion-final.ajustes.css"]
  .map((f) => readFileSync(path.join(root, f), "utf8")).join("\n");

describe("E09 · invitación Dennys y Lisbeth", () => {
  it("mantiene el evento en la plantilla final y los seis regalos categorizados", () => {
    expect(evento.plantilla).toBe("invitacion-final");
    expect(evento.regalos).toHaveLength(6);
    expect(evento.regalos.map((r) => r.categoria)).toEqual(expect.arrayContaining(["panales", "alimentacion", "ropa", "higiene", "accesorios"]));
  });

  it.each(["es", "en"] as const)("renderiza ruta de invitación en %s con controles/paneles accesibles", (lang) => {
    const html = renderToStaticMarkup(<PaginaInvitacion evento={evento} lang={lang} />);
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("invitacion-final");
    expect(html).toContain(`aria-label="${diccionariosInvitacionFinal[lang].tocaAria}"`);
    expect(html).toContain('id="rsvpForm"');
  });

  it.each(["es", "en"] as const)("la ruta real /%s/dennys-y-lisbeth usa invitacion-final", async (lang) => {
    const elemento = await InvitationPage({ params: Promise.resolve({ lang, slug: eventoReal.slug }) });
    const html = renderToStaticMarkup(elemento);
    expect(html).toContain("invitacion-final");
    expect(eventoReal.plantilla).toBe("invitacion-final");
  });

  it("/regalos del evento real muestra el panel de regalos", async () => {
    const page = await import("@/app/[lang]/[slug]/regalos/page");
    const html = renderToStaticMarkup(await page.default({ params: Promise.resolve({ lang: "es", slug: eventoReal.slug }) }));
    expect(html).toContain('role="dialog"');
    expect(html).toContain("gift-category-grid");
  });

  it("el esquema permite categoría y detalle para los regalos de la configuración", () => {
    expect(esquemaEvento.safeParse(evento).success).toBe(true);
  });

  it("incluye reglas razonables de contraste, contención del panel y adaptación móvil para D1–D3", () => {
    expect(css).toMatch(/#2e1b09/i);
    expect(css.replace(/\s+/g, " ")).toMatch(/\.gift-screen\s*\{[^}]*overflow:\s*hidden/);
    expect(css).toMatch(/max-height:\s*min\(100%,\s*1440px\)/);
    expect(css).toMatch(/event-intro/);
  });

  it("la escena conserva controles de apertura nativos y soporte reduced-motion", () => {
    const source = readFileSync(path.join(root, "components/invitacion-final/invitacion-final.tsx"), "utf8");
    expect(source).toMatch(/aria-label/);
    expect(source).toMatch(/type="button"/);
    expect(source).toMatch(/prefers-reduced-motion/);
    expect(source).toMatch(/function repetir/);
  });
});
