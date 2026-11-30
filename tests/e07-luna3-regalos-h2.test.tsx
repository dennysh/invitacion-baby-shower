import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PaginaRegalos from "@/app/[lang]/[slug]/regalos/page";
import { ListaRegalos } from "@/components/participacion";
import { diccionarios, type Lang } from "@/lib/diccionarios";
import { CARTA } from "./soporte-regalos";

// Luna ronda 3: la página de regalos tiene un h2 interno solo para lectores de pantalla (sr-only),
// con el título de la lista, y el h1 visible hace de título de la página.

vi.mock("server-only", () => ({}));

describe.each(["es", "en"] as const)("Luna3 · h2 interno sr-only en la página de regalos (%s)", (lang: Lang) => {
  const t = diccionarios[lang];

  it("la página renderiza un h2 sr-only con el título de la lista y enlazado por aria-labelledby", async () => {
    const html = renderToStaticMarkup(await PaginaRegalos({ params: Promise.resolve({ lang, slug: CARTA }) }));
    expect(html).toContain(`<h2 id="gifts-heading" class="sr-only">${t.giftList}</h2>`);
    expect(html).toContain(`aria-labelledby="gifts-heading"`);
  });

  it("el h2 sr-only va después del h1 visible de la página", async () => {
    const html = renderToStaticMarkup(await PaginaRegalos({ params: Promise.resolve({ lang, slug: CARTA }) }));
    expect(html.indexOf("<h1")).toBeGreaterThan(-1);
    expect(html.indexOf("<h2")).toBeGreaterThan(html.indexOf("<h1"));
  });

  it("sin hideHeading el h2 es visible (sin clase sr-only)", () => {
    const html = renderToStaticMarkup(<ListaRegalos slug={CARTA} lang={lang} t={t} />);
    expect(html).toContain(`<h2 id="gifts-heading">${t.giftList}</h2>`);
    expect(html).not.toContain("sr-only");
  });
});
