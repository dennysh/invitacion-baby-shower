import { describe, expect, it, vi } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { PaginaInvitacion } from "@/components/pagina-invitacion";
import { generateMetadata } from "@/app/[lang]/[slug]/page";
import { politicaContenido } from "@/lib/cabeceras-seguridad";
import { eventoOsitoReal } from "./e09-fixtures";

// ENCARGO_08 · título y vista previa (OG), textos del HTML renderizado sin atributos style (CSP),
// y que las imágenes y fuentes que referencia la portada existen en public/.

vi.mock("server-only", () => ({}));
vi.mock("next/image", async () => {
  const { createElement } = await import("react");
  return { default: (props: { src: string; alt: string }) => createElement("img", { src: props.src, alt: props.alt }) };
});
vi.mock("@/components/participacion", () => ({ FormularioRsvp: () => null, ListaRegalos: () => null }));
vi.mock("@/components/video-evento", () => ({ VideoEvento: () => null }));
vi.mock("@/components/estado-revelacion", () => ({ EstadoEvento: () => null }));
vi.mock("@/lib/eventos", async () => {
  const { eventoOsitoReal } = await import("./e09-fixtures");
  return { eventos: [eventoOsitoReal], buscarEvento: (slug: string) => slug === eventoOsitoReal.slug ? eventoOsitoReal : undefined };
});

const raiz = path.resolve(import.meta.dirname, "..");
const enPublic = (ruta: string) => path.join(raiz, "public", ruta);
const css = readFileSync(path.join(raiz, "app/globals.css"), "utf8");

describe("título y vista previa (OG) del osito", () => {
  it("el <title> en español dice 'Baby Shower & Revelación' (como la foto)", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ lang: "es", slug: eventoOsitoReal.slug }) });
    expect(String(meta.title)).toBe("Baby Shower & Revelación · Dennys y Lisbeth");
  });

  it("la vista previa (OG) tiene el mismo título y usa el recorte de la foto 1", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ lang: "es", slug: eventoOsitoReal.slug }) });
    const og = meta.openGraph as { title?: string; url?: string; images?: Array<{ url: URL | string; width?: number; height?: number }> };
    expect(og.title).toBe(meta.title);
    expect(String(og.images?.[0]?.url)).toMatch(/\/og\/osito-real\.jpg$/);
    expect(og.images?.[0]?.width).toBe(1200);
    expect(og.images?.[0]?.height).toBe(630);
    expect(og.url).toMatch(/\/es\/prueba-osito-real$/);
  });

  it("la imagen OG existe y es un JPEG", () => {
    const bytes = readFileSync(enPublic("og/osito-real.jpg"));
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1]).toBe(0xd8);
  });

  it("en /en el título queda en inglés (Baby Shower & Gender Reveal) y la vista previa usa la misma imagen", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ lang: "en", slug: eventoOsitoReal.slug }) });
    expect(String(meta.title)).toContain("Baby Shower & Gender Reveal");
    expect(String(meta.title)).toContain("Dennys and Lisbeth");
    const og = meta.openGraph as { images?: Array<{ url: URL | string }> };
    expect(String(og.images?.[0]?.url)).toMatch(/\/og\/osito-real\.jpg$/);
  });
});

describe("HTML renderizado: sin atributos style (CSP) y con las imágenes que existen", () => {
  const html = renderToStaticMarkup(<PaginaInvitacion evento={eventoOsitoReal} lang="es" />);

  it("el HTML inicial no tiene atributos style= ni etiquetas <style>", () => {
    expect(html).not.toMatch(/\sstyle=/);
    expect(html).not.toContain("<style");
  });

  it("no hay recursos externos en imágenes, scripts ni hojas de estilo (solo el enlace de pie)", () => {
    expect(html).not.toMatch(/<img[^>]+src="https?:/);
    expect(html).not.toMatch(/<script[^>]+src="https?:/);
    expect(html).not.toMatch(/<link[^>]+href="https?:/);
  });

  it("la portada muestra la foto cerrada con su alt en español y el sobre con nombre accesible", () => {
    expect(html).toContain('alt="Osito de peluche sosteniendo un sobre crema con lazo verde y sello dorado"');
    expect(html).toContain('aria-label="Abrir la invitación tocando el sobre"');
    expect(html).toContain("Toca el sobre para abrirlo");
  });

  it("los detalles y las secciones de abajo van ocultos antes de abrir", () => {
    expect(html).toMatch(/id="real-details"[^>]*hidden=""/);
    expect(html).toMatch(/aria-expanded="false"/);
  });

  it("todas las rutas /assets/osito-real/... que aparecen en el HTML existen en public/", () => {
    const rutas = [...html.matchAll(/\/assets\/osito-real\/[^\s",]+/g)].map((m) => m[0]);
    expect(rutas.length).toBeGreaterThan(0);
    for (const ruta of rutas) expect(existsSync(enPublic(ruta)), ruta).toBe(true);
  });

  it("las 18 variantes de imagen de la secuencia (3 fotos × 540/810/1086 × webp/avif) están en public/", () => {
    const archivos = readdirSync(enPublic("assets/osito-real"));
    expect(archivos).toHaveLength(18);
    for (const foto of ["1-cerrado", "2-abriendose", "3-abierto"]) {
      for (const ancho of [540, 810, 1086]) {
        for (const formato of ["webp", "avif"]) expect(archivos).toContain(`${foto}-${ancho}.${formato}`);
      }
    }
  });
});

describe("CSP intacta y fuentes autoalojadas", () => {
  it("style-src sigue siendo solo 'self' (sin 'unsafe-inline')", () => {
    expect(politicaContenido).toMatch(/style-src 'self'(;|$)/);
    expect(politicaContenido).not.toMatch(/style-src[^;]*unsafe-inline/);
  });

  it("font-src no admite hosts externos (solo 'self' y data:)", () => {
    expect(politicaContenido).toMatch(/font-src 'self' data:(;|$)/);
  });

  it("las fuentes de la portada (Pinyon Script y Cormorant Garamond) están en public/fonts", () => {
    expect(existsSync(enPublic("fonts/pinyon-script.woff2"))).toBe(true);
    expect(existsSync(enPublic("fonts/cormorant-garamond.woff2"))).toBe(true);
    expect(css).toMatch(/--font-script/);
  });
});
