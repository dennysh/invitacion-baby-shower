import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { metaOpenGraph } from "@/lib/meta-open-graph";
import { eventos } from "@/lib/eventos";
import type { Lang } from "@/lib/diccionarios";

const LANGS: Lang[] = ["es", "en"];
const URL_POR_DEFECTO = "http://localhost:3000";

describe("metaOpenGraph (L4)", () => {
  const original = process.env.NEXT_PUBLIC_SITE_URL;
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  });
  afterEach(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = original;
  });

  for (const evento of eventos) {
    for (const lang of LANGS) {
      it(`${evento.slug} (${lang}): título, descripción, imagen absoluta y locale`, () => {
        const meta = metaOpenGraph(evento, lang);
        const og = meta.openGraph;
        expect(meta.title).toBeTruthy();
        expect(og.title).toBe(meta.title);
        expect(meta.description).toBe(evento.frase[lang]);
        expect(og.description).toBe(evento.frase[lang]);
        expect(og.type).toBe("website");
        expect(og.locale).toBe(lang === "es" ? "es_EC" : "en_US");
        expect(og.url).toBe(`${URL_POR_DEFECTO}/${lang}/${evento.slug}`);
        expect(meta.metadataBase.toString()).toBe(`${URL_POR_DEFECTO}/`);

        const [imagen] = og.images;
        expect(imagen.url).toMatch(/^https?:\/\//);
        expect(() => new URL(imagen.url)).not.toThrow();
        expect(imagen.url).toBe(`${URL_POR_DEFECTO}/og/${evento.plantilla}.jpg`);
        expect(imagen.width).toBe(1200);
        expect(imagen.height).toBe(630);
        expect(meta.twitter.card).toBe("summary_large_image");
        expect(meta.twitter.images).toEqual([imagen.url]);
      });
    }
  }

  it("el título usa los padres en cada idioma", () => {
    const carta = eventos.find((e) => e.plantilla === "carta");
    if (!carta) throw new Error("falta la configuración de carta");
    expect(metaOpenGraph(carta, "es").title).toBe("Baby shower de Ana y Leo");
    expect(metaOpenGraph(carta, "en").title).toBe("Baby shower for Ana and Leo");
  });

  it("la imagen de cada evento existe en public/og", () => {
    for (const evento of eventos) {
      expect(existsSync(path.resolve("public/og", `${evento.plantilla}.jpg`))).toBe(true);
    }
  });

  it("usa NEXT_PUBLIC_SITE_URL como origen absoluto de la imagen cuando está definida", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://invitacion.ejemplo.test";
    const meta = metaOpenGraph(eventos[0], "es");
    expect(meta.openGraph.images[0].url).toBe(`https://invitacion.ejemplo.test/og/${eventos[0].plantilla}.jpg`);
    expect(meta.openGraph.url).toBe(`https://invitacion.ejemplo.test/es/${eventos[0].slug}`);
    expect(meta.metadataBase.toString()).toBe("https://invitacion.ejemplo.test/");
  });
});
