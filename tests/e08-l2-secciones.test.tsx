import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PaginaInvitacion } from "@/components/pagina-invitacion";
import { diccionarios, type Lang } from "@/lib/diccionarios";
import { eventoOsitoReal as oso } from "./e09-fixtures";
import { arbol, buscarTodos, clic, desmontar, montar, requerido, textoDe, type Host } from "./soporte-hooks";

// ENCARGO_08 · L2: en la página completa del osito, antes de abrir no se ve nada debajo de la portada
// (muro, video, encuesta/revelación, cuenta regresiva, fecha probable, confirmar asistencia, regalos);
// después de abrir aparecen, en ese orden, y la página hace scroll (ese bloque no está dentro del escenario de 100svh).

vi.mock("server-only", () => ({}));
vi.mock("react", async (importOriginal) => {
  const original = await importOriginal<typeof import("react")>();
  const arnes = await import("./soporte-hooks");
  return { ...original, useState: arnes.useState, useRef: arnes.useRef, useEffect: arnes.useEffect };
});
vi.mock("next/image", async () => {
  const { createElement } = await import("react");
  return { default: (props: { src: string; alt: string }) => createElement("img", { src: props.src, alt: props.alt }) };
});
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: (props: { href: string; className?: string; id?: string; children?: unknown }) =>
      createElement("a", { href: props.href, className: props.className, id: props.id }, props.children as never),
  };
});
vi.mock("@/components/participacion", () => ({ FormularioRsvp: () => null, ListaRegalos: () => null }));
// Video y revelación: marcas para ver su posición en el árbol (no hacen peticiones en el arnés).
vi.mock("@/components/video-evento", () => ({ VideoEvento: () => ({ type: "section", props: { id: "video-marca", children: "Video" } }) }));
vi.mock("@/components/estado-revelacion", () => ({ EstadoEvento: () => ({ type: "section", props: { id: "estado-marca", children: "Revelación" } }) }));

const css = readFileSync(path.resolve(import.meta.dirname, "../app/globals.css"), "utf8");
const T = diccionarios.es;
let frames: Array<() => void> = [];

function parcharFoco() {
  for (const host of buscarTodos((h) => h.props.ref !== undefined)) {
    const ref = host.props.ref as { current?: Record<string, unknown> | null };
    if (ref.current && !("focus" in ref.current)) ref.current.focus = vi.fn();
  }
}

function ejecutarFrames() {
  parcharFoco();
  const pendientes = frames;
  frames = [];
  pendientes.forEach((cb) => cb());
}

function montarPagina(lang: Lang) {
  montar(() => <PaginaInvitacion evento={oso} lang={lang} />);
}

// Abrir tarda 2,2 s (fundidos): se avanza el reloj falso y luego se ejecutan los frames pendientes.
function abrir(lang: Lang = "es") {
  clic(sobre(lang));
  vi.advanceTimersByTime(2200);
  ejecutarFrames();
}

const sobre = (lang: Lang = "es") =>
  requerido(buscarTodos((h) => h.tipo === "button" && h.props["aria-label"] === diccionarios[lang].bearEnvelope)[0], "sobre");
const detalles = () => requerido(buscarTodos((h) => h.props.id === "real-details")[0], "bloque de detalles");
const contenedorHijos = () =>
  requerido(buscarTodos((h) => h.tipo === "div" && "hidden" in h.props && buscarTodos((x) => x.props.id === "gracias", h.hijos).length > 0)[0], "contenedor de hijos");
const escenario = () => requerido(buscarTodos((h) => h.tipo === "div" && String(h.props.className ?? "").includes("real-stage"))[0], "escenario");
// Orden de aparición en el árbol (recorrido en profundidad) de los ids de cada sección.
const ordenDeIds = () => {
  const ids: string[] = [];
  const recorrer = (nodos: Array<Host | string>) => {
    for (const h of nodos) {
      if (typeof h === "string") continue;
      if (typeof h.props.id === "string") ids.push(h.props.id);
      recorrer(h.hijos);
    }
  };
  recorrer(arbol());
  return ids;
};

beforeEach(() => {
  frames = [];
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.setSystemTime(new Date("2026-11-22T12:00:00-05:00"));
  vi.stubGlobal("window", {
    setInterval: vi.fn(() => 1),
    clearInterval: vi.fn(),
    matchMedia: vi.fn(() => ({ matches: false })),
  });
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
    frames.push(cb);
    return frames.length;
  });
});

afterEach(() => {
  desmontar();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("L2 · antes de abrir no hay secciones visibles debajo de la portada", () => {
  it("el bloque de detalles y el contenedor de muro, video y revelación están hidden, inert y aria-hidden", () => {
    montarPagina("es");
    expect(detalles().props.hidden).toBe(true);
    expect(detalles().props.inert).toBe(true);
    expect(detalles().props["aria-hidden"]).toBe(true);
    expect(contenedorHijos().props.hidden).toBe(true);
    expect(contenedorHijos().props.inert).toBe(true);
    expect(contenedorHijos().props["aria-hidden"]).toBe(true);
  });

  it("el muro, el video y la revelación están dentro del contenedor oculto", () => {
    montarPagina("es");
    const dentro = (id: string) => buscarTodos((h) => h.props.id === id, contenedorHijos().hijos).length;
    expect(dentro("gracias")).toBe(1);
    expect(dentro("video-marca")).toBe(1);
    expect(dentro("estado-marca")).toBe(1);
  });

  it("el bloque de detalles está vacío: no hay cuenta regresiva, fecha probable, 'Confirmar asistencia' ni enlace a regalos", () => {
    montarPagina("es");
    // Fuera del bloque hay texto oculto (el diálogo de confirmación siempre está en el DOM, cerrado): por eso se mira solo el bloque.
    expect(textoDe(detalles().hijos)).toBe("");
    expect(buscarTodos((h) => h.props.id === "ver-regalos")).toHaveLength(0);
    expect(buscarTodos((h) => h.tipo === "button" && h.props.className === "dialog-action")).toHaveLength(0);
  });
});

describe("L2 · después de abrir aparecen las secciones, con scroll", () => {
  it("tras tocar el sobre: bloque de detalles visible, cuenta regresiva, fecha probable, confirmar asistencia y regalos", () => {
    montarPagina("es");
    abrir();
    expect(detalles().props.hidden).toBe(false);
    expect(contenedorHijos().props.hidden).toBe(false);
    const texto = textoDe(detalles().hijos);
    expect(texto).toContain(T.countdown);
    expect(texto).toContain(`${T.dueDate}: 14 de marzo de 2027`);
    expect(texto).toContain(T.rsvp);
    expect(buscarTodos((h) => h.props.id === "ver-regalos")).toHaveLength(1);
  });

  it("el orden tras abrir es: detalles, muro, video y revelación", () => {
    montarPagina("es");
    abrir();
    const ids = ordenDeIds().filter((id) => ["real-details", "gracias", "video-marca", "estado-marca"].includes(id));
    expect(ids).toEqual(["real-details", "gracias", "video-marca", "estado-marca"]);
  });

  it("el bloque de detalles no está dentro del escenario de 100svh: la página puede bajar", () => {
    montarPagina("es");
    abrir();
    expect(buscarTodos((h) => h.props.id === "real-details", escenario().hijos)).toHaveLength(0);
  });

  it("ningún ancestro de las secciones usa overflow:hidden (html, body, .page, .invitation, .real-page, .real-details)", () => {
    const bloques = css
      .split("\n")
      .filter((l) => /^(html|body|\.page|\.invitation|\.real-page|\.real-details)/.test(l) && /overflow:\s*hidden/.test(l));
    expect(bloques).toEqual([]);
  });

  it("'Volver a ver la apertura' vuelve a ocultar el bloque de detalles y el contenedor", () => {
    montarPagina("es");
    abrir();
    expect(detalles().props.hidden).toBe(false);
    clic(requerido(buscarTodos((h) => h.tipo === "button" && textoDe(h.hijos) === T.realReplay)[0], "volver a ver"));
    ejecutarFrames();
    expect(detalles().props.hidden).toBe(true);
    expect(contenedorHijos().props.hidden).toBe(true);
    expect(buscarTodos((h) => h.props.id === "ver-regalos")).toHaveLength(0);
  });
});
