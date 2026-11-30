import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Invitation } from "@/components/invitation";
import { diccionarios, type Lang } from "@/lib/diccionarios";
import { esquemaEvento, type Evento } from "@/lib/esquema-evento";
import carta from "@/content/eventos/ana-y-leo-carta";
import cajita from "@/content/eventos/ana-y-leo-cajita";
import { eventoOsitoReal as oso } from "./e09-fixtures";
import { buscarTodos, clic, desmontar, montar, requerido, textoDe, type Host } from "./soporte-hooks";

// ENCARGO_07, ampliación de Dennys: en la portada del osito, las secciones de abajo (muro, video,
// encuesta/revelación, confirmar asistencia, cuenta regresiva y regalos) no se ven antes de abrir.
// Al abrir aparecen; "Volver a ver la sorpresa" las oculta. La invitación no monta la lista de regalos.

const { countdown, listaRegalos, formularioRsvp } = vi.hoisted(() => ({
  countdown: vi.fn(() => null),
  listaRegalos: vi.fn(() => null),
  formularioRsvp: vi.fn(() => null),
}));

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
vi.mock("@/components/countdown", () => ({ Countdown: countdown }));
vi.mock("@/components/participacion", () => ({ FormularioRsvp: formularioRsvp, ListaRegalos: listaRegalos }));

let frames: Array<() => void> = [];

function ejecutarFrames() {
  for (const host of buscarTodos((h) => h.props.ref !== undefined)) {
    const ref = host.props.ref as { current?: Record<string, unknown> | null };
    if (ref.current && !("focus" in ref.current)) ref.current.focus = vi.fn();
  }
  const pendientes = frames;
  frames = [];
  pendientes.forEach((cb) => cb());
}

function montarEvento(evento: Evento, lang: Lang) {
  montar(() => (
    <Invitation
      slug={evento.slug}
      lang={lang}
      t={diccionarios[lang]}
      titulo={evento.titulo[lang]}
      padres={evento.padres}
      plantilla={evento.plantilla}
      fecha={evento.fecha}
      fechaNacimientoEstimada={evento.fechaNacimientoEstimada}
      lugar={evento.lugar}
      frase={evento.frase[lang]}
      saludo={evento.saludo?.[lang]}
      bebe={evento.bebe?.[lang]}
      subfrase={evento.subfrase?.[lang]}
      cierre={evento.cierre?.[lang]}
    >
      <section id="gracias" className="social">Muro de mensajes</section>
    </Invitation>
  ));
}

// Contenedor de los hijos de la invitación (muro, video, encuesta): el <div hidden> que contiene #gracias.
// Ojo: la portada del osito también tiene <div hidden> (la cabecera), por eso no se usa el primero.
const contenedorHijos = () =>
  requerido(buscarTodos((h) => h.tipo === "div" && "hidden" in h.props && buscarTodos((x) => x.props.id === "gracias", h.hijos).length > 0)[0], "contenedor de secciones");
// Bloque de detalles del osito (cuenta, fecha probable, RSVP, enlace de regalos).
const detallesOsito = () => buscarTodos((h) => h.props.id === "real-details")[0];
const muro = () => buscarTodos((h) => h.props.id === "gracias");
// Tras abrir, "Volver a ver la apertura" (realReplay) es el botón que vuelve a ocultar las secciones.
const botonVolver = () => buscarTodos((h) => h.tipo === "button" && textoDe(h.hijos) === diccionarios.es.realReplay)[0];
const sobre = () => requerido(buscarTodos((h) => h.tipo === "button" && h.props["aria-label"] === diccionarios.es.bearEnvelope)[0], "sobre");
const enlaceRegalos = () => buscarTodos((h) => h.tipo === "a" && h.props.id === "ver-regalos")[0] as Host | undefined;
const botonAsistencia = () => buscarTodos((h) => h.tipo === "button" && h.props.className === "dialog-action")[0] as Host | undefined;
// Sello táctil de la carta o de la cajita (el del osito es el sobre, con su propio nombre accesible).
const selloDe = (evento: Evento) => {
  const etiqueta = evento.plantilla === "carta" ? diccionarios.es.openCard : diccionarios.es.openBox;
  return requerido(buscarTodos((h) => h.tipo === "button" && h.props["aria-label"] === etiqueta)[0], `sello de ${evento.plantilla}`);
};
// Abrir el osito tarda 2,2 s (fundidos): se avanza el reloj falso y luego se ejecutan los frames pendientes.
const abrirOso = (host: Host) => {
  clic(host);
  vi.advanceTimersByTime(2200);
  ejecutarFrames();
};

beforeEach(() => {
  frames = [];
  countdown.mockClear();
  listaRegalos.mockClear();
  formularioRsvp.mockClear();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  // La fecha probable usa window.setInterval al abrir; en el entorno de pruebas no hay window.
  vi.stubGlobal("window", { setInterval: vi.fn(() => 1), clearInterval: vi.fn() });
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

describe("R2 · portada del osito: secciones ocultas hasta abrir", () => {
  it("antes de abrir, el contenedor de secciones está hidden, inert y aria-hidden, y el muro va dentro", () => {
    montarEvento(oso, "es");
    expect(contenedorHijos().props.hidden).toBe(true);
    expect(contenedorHijos().props.inert).toBe(true);
    expect(contenedorHijos().props["aria-hidden"]).toBe(true);
    expect(muro()).toHaveLength(1);
    expect(buscarTodos((h) => h.props.id === "gracias", contenedorHijos().hijos)).toHaveLength(1);
  });

  it("antes de abrir no se monta la cuenta regresiva, ni confirmar asistencia, ni el enlace de regalos", () => {
    montarEvento(oso, "es");
    expect(countdown).not.toHaveBeenCalled();
    expect(botonAsistencia()).toBeUndefined();
    expect(enlaceRegalos()).toBeUndefined();
    expect(textoDe()).not.toContain(diccionarios.es.dueDate);
  });

  it("tras tocar el sobre, las secciones aparecen (contenedor visible, cuenta, RSVP y enlace de regalos)", () => {
    montarEvento(oso, "es");
    abrirOso(sobre());

    expect(detallesOsito()?.props.hidden).toBe(false);
    expect(contenedorHijos().props.hidden).toBe(false);
    expect(contenedorHijos().props.inert).toBe(false);
    expect(contenedorHijos().props["aria-hidden"]).toBe(false);
    expect(countdown).toHaveBeenCalled();
    expect(botonAsistencia()).toBeDefined();
    expect(enlaceRegalos()).toBeDefined();
  });

  it("'Volver a ver la apertura' vuelve a ocultar las secciones y quita la cuenta, el RSVP y el enlace", () => {
    montarEvento(oso, "es");
    abrirOso(sobre());
    clic(requerido(botonVolver(), "Volver a ver la apertura"));
    ejecutarFrames();

    expect(contenedorHijos().props.hidden).toBe(true);
    expect(contenedorHijos().props.inert).toBe(true);
    expect(contenedorHijos().props["aria-hidden"]).toBe(true);
    expect(detallesOsito()?.props.hidden).toBe(true);
    expect(botonAsistencia()).toBeUndefined();
    expect(enlaceRegalos()).toBeUndefined();
  });

  it("se puede volver a abrir y las secciones reaparecen", () => {
    montarEvento(oso, "es");
    abrirOso(sobre());
    clic(requerido(botonVolver(), "Volver a ver la apertura"));
    ejecutarFrames();
    abrirOso(sobre());

    expect(contenedorHijos().props.hidden).toBe(false);
    expect(enlaceRegalos()).toBeDefined();
  });
});

describe("R2 · otras plantillas: las secciones siguen visibles como antes", () => {
  it.each([
    ["carta", carta],
    ["cajita", cajita],
  ] as const)("%s: el contenedor de secciones no va oculto antes de abrir", (_nombre, evento) => {
    montarEvento(evento, "es");
    expect(contenedorHijos().props.hidden).toBe(false);
    expect(contenedorHijos().props["aria-hidden"]).toBe(false);
  });
});

describe("R2 · la invitación no monta la lista de regalos ni los aportes", () => {
  // "oso" es la plantilla clásica, que ya no es la del evento real: se prueba con una copia construida con el esquema.
  const osoClasico = esquemaEvento.parse({ ...oso, plantilla: "oso" });
  it.each([
    ["osito-real", oso],
    ["oso", osoClasico],
    ["carta", carta],
    ["cajita", cajita],
  ] as const)("%s abierta: ListaRegalos no se llama y aparece el enlace a la página de regalos", (_nombre, evento) => {
    montarEvento(evento, "es");
    if (evento.plantilla === "oso" || evento.plantilla === "osito-real") abrirOso(sobre());
    else {
      clic(selloDe(evento));
      ejecutarFrames();
    }

    expect(listaRegalos).not.toHaveBeenCalled();
    expect(enlaceRegalos()).toBeDefined();
  });

  it("el enlace de regalos apunta a /es/<slug>/regalos con el texto en español", () => {
    montarEvento(oso, "es");
    abrirOso(sobre());
    expect(enlaceRegalos()?.props.href).toBe("/es/prueba-osito-real/regalos");
    expect(textoDe(enlaceRegalos()?.hijos ?? [])).toBe(diccionarios.es.seeGiftList);
    expect(diccionarios.es.seeGiftList).toBe("Ver lista de regalos");
  });

  it("el enlace de regalos apunta a /en/<slug>/regalos con el texto en inglés", () => {
    montarEvento(oso, "en");
    abrirOso(requerido(buscarTodos((h) => h.tipo === "button" && h.props["aria-label"] === diccionarios.en.bearEnvelope)[0], "sobre EN"));
    expect(enlaceRegalos()?.props.href).toBe("/en/prueba-osito-real/regalos");
    expect(textoDe(enlaceRegalos()?.hijos ?? [])).toBe("See gift list");
  });
});
