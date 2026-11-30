import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PortadaOso } from "@/components/portada-oso";
import { diccionarios } from "@/lib/diccionarios";
import oso from "@/content/eventos/dennys-y-lisbeth";

vi.mock("server-only", () => ({}));
vi.mock("next/image", async () => {
  const { createElement } = await import("react");
  return { default: (props: { src: string; alt: string }) => createElement("img", { src: props.src, alt: props.alt }) };
});

const css = readFileSync(path.resolve(import.meta.dirname, "../app/globals.css"), "utf8");
const lineas = css.split("\n");
const bloqueReducido = lineas.find((l) => l.includes("prefers-reduced-motion") && l.includes(".oso-stage *")) ?? "";
const transicionBase = (selector: string) => lineas.find((l) => l.startsWith(selector)) ?? "";

describe("L2 · reduced-motion: la portada no tiene animación larga", () => {
  it("existe la regla prefers-reduced-motion para la escena del osito", () => {
    expect(bloqueReducido).not.toBe("");
  });

  it("dentro de la escena se quitan todas las animaciones (osito que respira, chispas)", () => {
    expect(bloqueReducido).toMatch(/\.oso-stage \*\s*\{\s*animation:\s*none\s*!important;/);
  });

  it("las transiciones que quedan son fundidos de opacidad de 0,2 s o menos", () => {
    const m = bloqueReducido.match(/\.oso-stage \*\s*\{[^}]*transition:\s*opacity\s*([\d.]+)s\s*!important;/);
    expect(m).not.toBeNull();
    expect(Number(m?.[1])).toBeLessThanOrEqual(0.2);
  });

  it("la tarjeta de la invitación no se desplaza ni gira (solo se funde)", () => {
    expect(bloqueReducido).toMatch(/\.oso-card\s*\{\s*transform:\s*none;?\s*\}/);
  });

  it("sin reduced-motion el movimiento es largo: la regla anula algo real (sanidad)", () => {
    expect(transicionBase(".oso-bear {")).toMatch(/transition:left 1\.9s/);
    expect(transicionBase(".oso-card {")).toMatch(/transform 1\.9s/);
    expect(css).toMatch(/@keyframes oso-breathe/);
    expect(css).toMatch(/@keyframes oso-twinkle/);
  });

  it("el osito que respira y las chispas están dentro de la escena .oso-stage (cubiertos por la regla)", () => {
    const t = diccionarios.es;
    const html = renderToStaticMarkup(
      <PortadaOso
        abierta={false}
        toggle={() => undefined}
        lang="es"
        t={t}
        padres={oso.padres}
        fecha={oso.fecha}
        lugar={oso.lugar}
        frase={oso.frase.es}
        titleRef={{ current: null }}
        coverRef={{ current: null }}
      />,
    );
    const inicioEscena = html.indexOf('class="oso-stage');
    expect(inicioEscena).toBeGreaterThan(-1);
    for (const marca of ["oso-bear-inner", "oso-spark one", "oso-spark two", "oso-spark three", "oso-card"]) {
      const pos = html.indexOf(marca);
      expect(pos, marca).toBeGreaterThan(inicioEscena);
    }
  });
});
