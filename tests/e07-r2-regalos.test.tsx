import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import * as paginaRegalos from "@/app/[lang]/[slug]/regalos/page";
import { diccionarios, type Lang } from "@/lib/diccionarios";
import { eventos } from "@/lib/eventos";
import { eventoOsitoReal } from "./e09-fixtures";

// ENCARGO_07, ampliación de Dennys: la lista de regalos y los aportes salen de la invitación y van a
// /[lang]/[slug]/regalos, con enlace de vuelta. Idioma o slug inválidos → 404.

const { listaRegalos } = vi.hoisted(() => ({ listaRegalos: vi.fn<(props: Record<string, unknown>) => null>(() => null) }));

vi.mock("server-only", () => ({}));
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: (props: { href: string; className?: string; children?: unknown }) =>
      createElement("a", { href: props.href, className: props.className }, props.children as never),
  };
});
vi.mock("@/components/participacion", () => ({ FormularioRsvp: () => null, ListaRegalos: listaRegalos }));
vi.mock("@/lib/eventos", async () => {
  const { eventoOsitoReal } = await import("./e09-fixtures");
  const carta = (await import("@/content/eventos/ana-y-leo-carta")).default;
  const cajita = (await import("@/content/eventos/ana-y-leo-cajita")).default;
  const eventos = [carta, cajita, eventoOsitoReal];
  return { eventos, buscarEvento: (slug: string) => eventos.find((evento) => evento.slug === slug) };
});

const { default: PaginaRegalos, generateMetadata, generateStaticParams, dynamicParams } = paginaRegalos;

function digestDe(error: unknown): string {
  return typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : "";
}

async function capturarError(promesa: Promise<unknown>): Promise<string> {
  try {
    await promesa;
  } catch (error) {
    return digestDe(error);
  }
  return "";
}

const EVENTO = eventoOsitoReal.slug;

describe("R2 · la página de regalos existe y tiene rutas estáticas válidas", () => {
  it("genera todas las combinaciones de idioma y slug (es/en × eventos)", () => {
    const parametros = generateStaticParams();
    expect(parametros).toHaveLength(eventos.length * 2);
    for (const evento of eventos) {
      for (const lang of ["es", "en"]) {
        expect(parametros).toContainEqual({ lang, slug: evento.slug });
      }
    }
  });

  it("no acepta combinaciones que no se generaron en build (dynamicParams = false)", () => {
    expect(dynamicParams).toBe(false);
  });

  it("la lista de regalos y los aportes están en la página de regalos, no en la invitación", () => {
    // ListaRegalos incluye DialogoAporte (aportes en dinero) y se exporta desde participacion.
    const fuente = readFileSync(path.resolve(import.meta.dirname, "../components/participacion.tsx"), "utf8");
    const inicio = fuente.indexOf("export function ListaRegalos");
    expect(inicio).toBeGreaterThan(-1);
    expect(fuente.indexOf("<DialogoAporte", inicio)).toBeGreaterThan(inicio);
  });
});

describe.each(["es", "en"] as const)("R2 · página de regalos en %s", (lang: Lang) => {
  const t = diccionarios[lang];

  it("muestra el título, los padres y monta la lista de regalos (y aportes) del evento", async () => {
    const html = renderToStaticMarkup(await PaginaRegalos({ params: Promise.resolve({ lang, slug: EVENTO }) }));
    expect(html).toContain(t.giftList);
    expect(html).toContain(eventoOsitoReal.padres);
    expect(listaRegalos.mock.lastCall?.[0]).toMatchObject({ slug: EVENTO, lang });
  });

  it("tiene enlace de vuelta a la invitación de este evento e idioma", async () => {
    const html = renderToStaticMarkup(await PaginaRegalos({ params: Promise.resolve({ lang, slug: EVENTO }) }));
    expect(html).toContain(`href="/${lang}/${EVENTO}"`);
    expect(html).toContain(t.returnBack);
  });

  it("también existe para la carta y la cajita", async () => {
    for (const slug of ["ana-y-leo-carta", "ana-y-leo-cajita"]) {
      const html = renderToStaticMarkup(await PaginaRegalos({ params: Promise.resolve({ lang, slug }) }));
      expect(html).toContain(`href="/${lang}/${slug}"`);
    }
  });

  it("los metadatos usan el título de la lista de regalos", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ lang, slug: EVENTO }) });
    expect(meta.title).toBe(`${t.giftList} · ${eventoOsitoReal.padres}`);
    expect(meta.openGraph).toMatchObject({ url: `/${lang}/${EVENTO}/regalos` });
  });
});

describe("R2 · la página de regalos responde 404 con idioma o slug inválidos", () => {
  it.each(["fr", "ES", "xx"])("idioma '%s' → 404 en la página", async (lang) => {
    expect(await capturarError(PaginaRegalos({ params: Promise.resolve({ lang, slug: EVENTO }) }))).toContain("404");
  });

  it("slug inexistente → 404 en la página", async () => {
    expect(await capturarError(PaginaRegalos({ params: Promise.resolve({ lang: "es", slug: "no-existe" }) }))).toContain("404");
  });

  it("idioma inválido → 404 en los metadatos", async () => {
    expect(await capturarError(generateMetadata({ params: Promise.resolve({ lang: "fr", slug: EVENTO }) }))).toContain("404");
  });

  it("slug inexistente → 404 en los metadatos", async () => {
    expect(await capturarError(generateMetadata({ params: Promise.resolve({ lang: "en", slug: "no-existe" }) }))).toContain("404");
  });
});
