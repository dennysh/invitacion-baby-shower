import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import postcss, { type AtRule, type ChildNode, type Rule } from "postcss";
import { renderToStaticMarkup } from "react-dom/server";
import { PortadaOso } from "@/components/portada-oso";
import { diccionarios, type Lang } from "@/lib/diccionarios";
import oso from "@/content/eventos/dennys-y-lisbeth";

// ENCARGO_07, ampliación de Dennys: a 360–430 px el nombre "Dennys y Lisbeth" no queda tapado por el oso,
// y la fila fecha|hora|lugar y el cierre no se pisan entre sí ni con el osito.
// No hay navegador en el entorno de pruebas: la comprobación es estructural (reglas CSS y marcado).

vi.mock("server-only", () => ({}));
vi.mock("next/image", async () => {
  const { createElement } = await import("react");
  return { default: (props: { src: string; alt: string }) => createElement("img", { src: props.src, alt: props.alt }) };
});

// ---- Modelo mínimo de la cascada de app/globals.css -------------------------------------------
// Se aplican las reglas de nivel superior y las de @media(max-width:600px) (todos los anchos 360–430 px).
// Dentro de un selector exacto gana la última declaración en orden de archivo.
// Limitación: no compara especificidad entre selectores distintos; por eso cada comprobación usa un selector concreto.

type Entrada = { selector: string; medio: string; decl: Map<string, string> };

function entrada(regla: Rule, medio: string): Entrada {
  const decl = new Map<string, string>();
  regla.each((nodo) => {
    if (nodo.type === "decl") decl.set(nodo.prop, nodo.value);
  });
  return { selector: regla.selector, medio, decl };
}

const hoja = postcss.parse(readFileSync(path.resolve(import.meta.dirname, "../app/globals.css"), "utf8"));
const entradas: Entrada[] = [];
hoja.nodes.forEach((nodo: ChildNode) => {
  if (nodo.type === "rule") entradas.push(entrada(nodo, ""));
  if (nodo.type === "atrule" && nodo.name === "media") {
    const medio = `@media${(nodo as AtRule).params.replace(/\s+/g, "")}`;
    (nodo as AtRule).each((hijo) => {
      if (hijo.type === "rule") entradas.push(entrada(hijo, medio));
    });
  }
});

const aplica = (medio: string) => medio === "" || medio === "@media(max-width:600px)";

function efectivo(selector: string): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const e of entradas) {
    if (e.selector === selector && aplica(e.medio)) for (const [prop, valor] of e.decl) mapa.set(prop, valor);
  }
  return mapa;
}

const selectoresOso = [...new Set(entradas.map((e) => e.selector))].filter((s) => /\.oso-/.test(s));
const posicionDe = (selector: string) => efectivo(selector).get("position");

// ---- Marcado ----------------------------------------------------------------------------------

function portada(lang: Lang) {
  return renderToStaticMarkup(
    <PortadaOso
      abierta={false}
      toggle={() => undefined}
      lang={lang}
      t={diccionarios[lang]}
      padres={oso.padres}
      fecha={oso.fecha}
      lugar={oso.lugar}
      saludo={oso.saludo?.[lang]}
      bebe={oso.bebe?.[lang]}
      frase={oso.frase[lang]}
      subfrase={oso.subfrase?.[lang]}
      cierre={oso.cierre?.[lang]}
      titleRef={{ current: null }}
      coverRef={{ current: null }}
    />,
  );
}

describe("R2 · portada cerrada: nombre y oso en flujo normal", () => {
  it("el escenario cerrado es una rejilla en flujo (los bloques ocupan filas distintas)", () => {
    expect(efectivo(".oso-stage:not(.oso-open)").get("display")).toBe("grid");
  });

  it.each([".oso-welcome", ".oso-bear", ".oso-prompt"])("%s no está posicionado de forma absoluta", (selector) => {
    expect(posicionDe(selector)).toBeDefined();
    expect(["static", "relative"]).toContain(posicionDe(selector));
  });

  it("el bloque del nombre no se desplaza (sin top/left/inset) para salir del flujo", () => {
    const welcome = efectivo(".oso-welcome");
    for (const prop of ["top", "left", "right", "bottom", "inset"]) {
      expect(welcome.get(prop) ?? "auto", prop).toBe("auto");
    }
  });

  it("nada coloca en filas o áreas concretas el nombre ni el oso (no se pueden solapar por rejilla)", () => {
    for (const selector of [".oso-welcome", ".oso-bear", ".oso-prompt", ".oso-stage:not(.oso-open)"]) {
      const mapa = efectivo(selector);
      expect([...mapa.keys()].filter((p) => /^grid-(row|column|area)/.test(p)), selector).toEqual([]);
    }
  });

  it("el oso deja separación respecto al bloque de arriba (margen superior > 0)", () => {
    const margen = efectivo(".oso-bear").get("margin") ?? "";
    expect(margen.split(/\s+/)[0]).not.toMatch(/^0(px)?$/);
  });

  it("el nombre queda antes que el oso en el orden del documento y no anidado dentro de él", () => {
    const html = portada("es");
    const inicio = html.indexOf('class="oso-welcome"');
    const fin = html.indexOf("</div>", inicio);
    expect(inicio).toBeGreaterThan(-1);
    const bloque = html.slice(inicio, fin);
    expect(bloque).toContain("Dennys y Lisbeth");
    expect(bloque).not.toContain("oso-bear");
    expect(html.indexOf('class="oso-bear"')).toBeGreaterThan(fin);
  });

  it("en inglés el nombre también va en el bloque de bienvenida, antes del oso", () => {
    const html = portada("en");
    const inicio = html.indexOf('class="oso-welcome"');
    const fin = html.indexOf("</div>", inicio);
    expect(html.slice(inicio, fin)).toContain("Dennys and Lisbeth");
    expect(html.indexOf('class="oso-bear"')).toBeGreaterThan(fin);
  });
});

describe("R2 · invitación abierta: texto en flujo, fila de datos y cierre separados del osito", () => {
  it("el cuerpo de la invitación y su texto están en flujo (no absolutos)", () => {
    expect(efectivo(".oso-open .oso-card").get("position")).toBe("relative");
    expect(efectivo(".oso-copy").get("position")).toBe("relative");
  });

  it("la fila fecha|hora|lugar es una rejilla de tres columnas en flujo", () => {
    const datos = efectivo(".oso-details");
    expect(datos.get("display")).toBe("grid");
    expect(datos.get("grid-template-columns")).toMatch(/^repeat\(3,/);
    expect(posicionDe(".oso-details>div")).toBeUndefined();
  });

  it("la banda inferior (osito + cierre) es una rejilla en flujo con separación superior", () => {
    const banda = efectivo(".oso-bottom");
    expect(banda.get("display")).toBe("grid");
    expect(banda.get("grid-template-columns")).toMatch(/minmax\(0,1fr\)/);
    expect(banda.get("margin-top")).not.toMatch(/^0(px)?$/);
  });

  it("el cierre '¡Te esperamos…!' va en flujo (position static, sin margen propio)", () => {
    expect(posicionDe(".oso-closing")).toBe("static");
    expect(efectivo(".oso-closing").get("margin")).toMatch(/^0$/);
  });

  it("el osito de la banda inferior no está absoluto", () => {
    expect(posicionDe(".oso-corner-bear")).toBeUndefined();
  });

  it("en la invitación abierta la portada cerrada se oculta (no queda debajo del texto)", () => {
    const oculto = efectivo(".oso-open :is(.oso-welcome,.oso-prompt,.oso-spark,.oso-bear)");
    expect(oculto.get("display")).toBe("none");
  });
});

describe("R2 · ningún bloque de texto usa posicionamiento absoluto", () => {
  const bloquesDeTexto = [
    ".oso-welcome",
    ".oso-bear",
    ".oso-prompt",
    ".oso-copy",
    ".oso-closing",
    ".oso-details",
    ".oso-bottom",
    ".oso-open .oso-card",
    ".oso-corner-bear",
  ];

  it.each(bloquesDeTexto)("%s tiene reglas aplicables y no es absoluto", (selector) => {
    expect(efectivo(selector).size, `${selector} sin reglas`).toBeGreaterThan(0);
    expect(posicionDe(selector)).not.toBe("absolute");
    expect(posicionDe(selector)).not.toBe("fixed");
  });

  it("solo son absolutos los elementos decorativos y las áreas táctiles del oso", () => {
    // Decorativos (aria-hidden): chispas, ramitas, luna, marco. Área táctil: el sobre (botón transparente).
    // La tarjeta de la invitación (.oso-card) se trata aparte en la prueba siguiente.
    const permitidos = /^\.oso-(spark|sprig|moon|frame|envelope|card)$/;
    const absolutos = selectoresOso.filter((s) => {
      const pos = posicionDe(s);
      return pos === "absolute" || pos === "fixed";
    });
    expect(absolutos.filter((s) => !permitidos.test(s))).toEqual([]);
  });

  it("la tarjeta de la invitación es absoluta solo mientras la portada está cerrada, y allí es invisible e inerte", () => {
    // Estado cerrado: .oso-card ocupa el escenario con opacity 0. Está aria-hidden e inert y no se ve.
    // Su texto no se pinta mientras la portada está cerrada; al abrir pasa a flujo normal (prueba anterior).
    expect(posicionDe(".oso-card")).toBe("absolute");
    expect(efectivo(".oso-card").get("opacity")).toBe("0");
    const html = portada("es");
    const etiqueta = html.slice(html.indexOf('id="oso-invitacion"'), html.indexOf(">", html.indexOf('id="oso-invitacion"')));
    expect(etiqueta).toContain('aria-hidden="true"');
    expect(etiqueta).toContain('inert=""');
  });
});
