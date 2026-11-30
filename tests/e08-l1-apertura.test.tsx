import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Invitation } from "@/components/invitation";
import { diccionarios, type Lang } from "@/lib/diccionarios";
import { eventoOsitoReal as oso } from "./e09-fixtures";
import { buscarTodos, clic, desmontar, montar, requerido, textoDe } from "./soporte-hooks";

// ENCARGO_08 · L1: tocar el sobre, tocar el botón o Tab + Enter abren la invitación del osito;
// "Volver a ver la apertura" repite la secuencia y vuelve a ocultar las secciones; con reduced-motion
// hay un solo fundido (1 → 3). Se prueba con el arnés de hooks de tests/soporte-hooks.ts (sin DOM):
// el teclado se modela como el clic que un <button> nativo dispara con Enter o Espacio.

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
vi.mock("@/components/countdown", () => ({ Countdown: () => null }));
vi.mock("@/components/participacion", () => ({ FormularioRsvp: () => null, ListaRegalos: () => null }));

const css = readFileSync(path.resolve(import.meta.dirname, "../app/globals.css"), "utf8");
const lineaReducida = css.split("\n").find((l) => l.includes("prefers-reduced-motion") && l.includes(".real-photo-1")) ?? "";
const T = diccionarios.es;
// Lo que tarda el osito en quedar abierto: 800 ms (cerrado → abriéndose) + 700 ms (→ tarjeta) + 700 ms (tarjeta visible).
const APERTURA_MS = 2200;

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

function avanzar(ms: number) {
  vi.advanceTimersByTime(ms);
}

function stubVentana(reducida: boolean) {
  vi.stubGlobal("window", {
    setInterval: vi.fn(() => 1),
    clearInterval: vi.fn(),
    matchMedia: vi.fn(() => ({ matches: reducida })),
  });
}

function montarOso(lang: Lang) {
  const t = diccionarios[lang];
  montar(() => (
    <Invitation
      slug={oso.slug}
      lang={lang}
      t={t}
      titulo={oso.titulo[lang]}
      padres={oso.padres}
      plantilla={oso.plantilla}
      fecha={oso.fecha}
      fechaNacimientoEstimada={oso.fechaNacimientoEstimada}
      lugar={oso.lugar}
      frase={oso.frase[lang]}
      saludo={oso.saludo?.[lang]}
      bebe={oso.bebe?.[lang]}
      subfrase={oso.subfrase?.[lang]}
      cierre={oso.cierre?.[lang]}
    >
      <section id="gracias">Muro de mensajes</section>
    </Invitation>
  ));
}

const sobre = (lang: Lang = "es") =>
  requerido(buscarTodos((h) => h.tipo === "button" && h.props["aria-label"] === diccionarios[lang].bearEnvelope)[0], "sobre");
const botonPortada = () => requerido(buscarTodos((h) => h.tipo === "button" && textoDe(h.hijos) === T.realOpen)[0], "botón de la portada");
const botonVolver = () => requerido(buscarTodos((h) => h.tipo === "button" && textoDe(h.hijos) === T.realReplay)[0], "botón de volver a ver");
const escenario = () => requerido(buscarTodos((h) => h.tipo === "div" && String(h.props.className ?? "").includes("real-stage"))[0], "escenario");
const faseActual = () => /real-phase-(\d)/.exec(String(escenario().props.className))?.[1];
const detalles = () => requerido(buscarTodos((h) => h.props.id === "real-details")[0], "bloque de detalles");
const contenedorHijos = () =>
  requerido(buscarTodos((h) => h.tipo === "div" && "hidden" in h.props && buscarTodos((x) => x.props.id === "gracias", h.hijos).length > 0)[0], "contenedor de hijos");
const fotos = () => buscarTodos((h) => h.tipo === "img");
const estaAbierto = () => detalles().props.hidden === false;

function abrirCon(host: ReturnType<typeof sobre>) {
  clic(host);
  avanzar(APERTURA_MS);
  ejecutarFrames();
}

// Avanza el reloj de 10 en 10 ms hasta que se abre; devuelve las fases distintas que se vieron y el tiempo.
function fasesHastaAbrir(): { fases: string[]; ms: number } {
  const fases: string[] = [];
  const registrar = () => {
    const f = faseActual() ?? "?";
    if (fases.at(-1) !== f) fases.push(f);
  };
  registrar();
  let ms = 0;
  while (!estaAbierto() && ms < 5000) {
    avanzar(10);
    ms += 10;
    registrar();
  }
  ejecutarFrames();
  return { fases, ms };
}

beforeEach(() => {
  frames = [];
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  stubVentana(false);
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

describe("L1 · controles de apertura", () => {
  it("el sobre es un <button> con nombre accesible y aria-expanded=false antes de abrir", () => {
    montarOso("es");
    const s = sobre();
    expect(s.tipo).toBe("button");
    expect(s.props["aria-expanded"]).toBe(false);
    expect(s.props["aria-controls"]).toBe("real-details");
    expect(s.props.hidden).toBe(false);
  });

  it("tocar el sobre abre: queda la tarjeta (fase 3), aparece 'Volver a ver la apertura' y el sobre se oculta", () => {
    montarOso("es");
    abrirCon(sobre());
    expect(faseActual()).toBe("3");
    expect(estaAbierto()).toBe(true);
    expect(botonVolver().props.hidden).toBe(false);
    expect(sobre().props.hidden).toBe(true);
  });

  it("tocar el botón 'Toca el sobre para abrirlo' también abre", () => {
    montarOso("es");
    expect(botonPortada().tipo).toBe("button");
    abrirCon(botonPortada());
    expect(faseActual()).toBe("3");
    expect(estaAbierto()).toBe(true);
  });

  it("Tab + Enter: los dos controles son <button> nativos, enfocables y sin deshabilitar; Enter dispara el clic y abre", () => {
    montarOso("es");
    for (const control of [sobre(), botonPortada()]) {
      expect(control.tipo).toBe("button");
      expect(control.props.tabIndex).toBeUndefined();
      expect(control.props.disabled).toBeFalsy();
    }
    clic(botonPortada()); // lo que hace Enter sobre un <button> enfocado
    avanzar(APERTURA_MS);
    ejecutarFrames();
    expect(estaAbierto()).toBe(true);
  });

  it("aria-expanded pasa de false a true al abrir (sobre y botón)", () => {
    montarOso("es");
    abrirCon(sobre());
    const expandidos = buscarTodos((h) => "aria-expanded" in h.props);
    expect(expandidos.length).toBeGreaterThanOrEqual(2);
    expect(expandidos.every((h) => h.props["aria-expanded"] === true)).toBe(true);
  });

  it("'Volver a ver la apertura' repite la secuencia desde el cerrado y vuelve a ocultar las secciones", () => {
    montarOso("es");
    abrirCon(sobre());
    clic(botonVolver());
    ejecutarFrames();
    expect(faseActual()).toBe("0");
    expect(sobre().props.hidden).toBe(false);
    expect(botonVolver().props.hidden).toBe(true);
    expect(detalles().props.hidden).toBe(true);
    expect(contenedorHijos().props.hidden).toBe(true);
    expect(sobre().props["aria-expanded"]).toBe(false);
  });

  it("tras 'Volver a ver la apertura' se puede volver a abrir y la secuencia se repite completa", () => {
    montarOso("es");
    abrirCon(sobre());
    clic(botonVolver());
    ejecutarFrames();
    clic(sobre());
    const { fases, ms } = fasesHastaAbrir();
    expect(fases).toEqual(["1", "2", "3"]);
    expect(ms).toBe(APERTURA_MS);
    expect(estaAbierto()).toBe(true);
  });

  it("al volver a ver la apertura, el foco regresa al botón de la portada", () => {
    montarOso("es");
    abrirCon(sobre());
    const foco = vi.fn();
    const portada = requerido(buscarTodos((h) => h.tipo === "button" && h.props["aria-controls"] === "real-details" && textoDe(h.hijos) === T.realOpen)[0], "botón de la portada");
    (portada.props.ref as { current: { focus: unknown } }).current.focus = foco;
    clic(botonVolver());
    ejecutarFrames();
    expect(foco).toHaveBeenCalled();
  });
});

describe("L1 · secuencia de la apertura", () => {
  it("con movimiento normal: 1 (cerrado → abriéndose), 2 (tarjeta asomando), 3 (tarjeta), abierto en 2,2 s", () => {
    montarOso("es");
    clic(sobre());
    const { fases, ms } = fasesHastaAbrir();
    expect(fases).toEqual(["1", "2", "3"]);
    expect(ms).toBe(APERTURA_MS);
    expect(ms).toBeLessThanOrEqual(3000);
  });

  it("con prefers-reduced-motion: un solo fundido de 1 a 3, sin la fase 2", () => {
    stubVentana(true);
    montarOso("es");
    clic(sobre());
    const { fases, ms } = fasesHastaAbrir();
    expect(fases).toEqual(["1", "3"]);
    expect(ms).toBeLessThanOrEqual(800);
    expect(estaAbierto()).toBe(true);
  });

  it("la regla reducida del CSS quita el zoom y el brillo y deja solo la opacidad de la foto", () => {
    expect(lineaReducida).toMatch(/\.real-photo \{ transition:opacity \.7s; transform:none!important; \}/);
    expect(lineaReducida).toMatch(/\.real-seal-glow \{ display:none; \}/);
    expect(lineaReducida).toMatch(/\.real-photo-1 \{ opacity:0!important; \}/);
  });

  it("los fundidos duran entre 0,5 y 0,8 s y el zoom es de 1,05 como máximo (CSS)", () => {
    const fundido = css.match(/\.real-photo \{[^}]*transition:opacity ([\d.]+)s/);
    expect(fundido).not.toBeNull();
    expect(Number(fundido?.[1])).toBeGreaterThanOrEqual(0.5);
    expect(Number(fundido?.[1])).toBeLessThanOrEqual(0.8);
    const zoom = css.match(/\.real-phase-1 \.real-photo-0 \{ transform:scale\(([\d.]+)\)/);
    expect(zoom).not.toBeNull();
    expect(Number(zoom?.[1])).toBeLessThanOrEqual(1.05);
  });
});

describe("L1 · imágenes y CSP", () => {
  it("la portada carga primero; las fotos 2 y 3 se piden después de dos frames", () => {
    montarOso("es");
    expect(fotos().map((f) => f.props.src)).toEqual(["/assets/osito-real/1-cerrado-810.webp"]);
    ejecutarFrames();
    expect(fotos()).toHaveLength(1);
    ejecutarFrames();
    expect(fotos()).toHaveLength(3);
  });

  it("la foto 3 (tarjeta) tiene alt con todo el texto impreso", () => {
    montarOso("es");
    ejecutarFrames();
    ejecutarFrames();
    const tarjeta = requerido(fotos().find((f) => String(f.props.alt).includes("Estás invitado")), "foto de la tarjeta");
    const alt = String(tarjeta.props.alt);
    for (const texto of ["Una dulce espera", "Dennys & Lisbeth", "Estás invitado", "Un bebé en camino", "Baby Shower & Revelación", "31 de diciembre", "14:00", "Barrio La Loma"]) {
      expect(alt, texto).toContain(texto);
    }
  });

  it("la foto de la portada tiene alt descriptivo y la de la apertura queda oculta para lectores de pantalla", () => {
    montarOso("es");
    ejecutarFrames();
    ejecutarFrames();
    const [portada] = fotos();
    expect(portada.props.alt).toBe(T.realClosedAlt);
    const capaApertura = requerido(buscarTodos((h) => String(h.props.className ?? "") === "real-photo real-photo-1")[0], "capa de la apertura");
    expect(capaApertura.props["aria-hidden"]).toBe(true);
  });

  it("ningún elemento lleva el atributo style, ni cerrado ni abierto (CSP sin 'unsafe-inline' en estilos)", () => {
    montarOso("es");
    ejecutarFrames();
    ejecutarFrames();
    expect(buscarTodos((h) => "style" in h.props)).toHaveLength(0);
    clic(sobre());
    avanzar(APERTURA_MS);
    ejecutarFrames();
    expect(buscarTodos((h) => "style" in h.props)).toHaveLength(0);
  });
});
