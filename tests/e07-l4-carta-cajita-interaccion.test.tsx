import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Invitation } from "@/components/invitation";
import { diccionarios } from "@/lib/diccionarios";
import carta from "@/content/eventos/ana-y-leo-carta";
import cajita from "@/content/eventos/ana-y-leo-cajita";
import { buscarTodos, clic, desmontar, montar, requerido, textoDe, type Host } from "./soporte-hooks";

vi.mock("server-only", () => ({}));
vi.mock("react", async (importOriginal) => {
  const original = await importOriginal<typeof import("react")>();
  const arnes = await import("./soporte-hooks");
  return { ...original, useState: arnes.useState, useRef: arnes.useRef, useEffect: arnes.useEffect };
});
vi.mock("next/image", () => ({
  default: (props: { src: string; alt: string }) => ({ type: "img", props: { src: props.src, alt: props.alt } }),
}));
vi.mock("@/components/countdown", () => ({ Countdown: () => null }));
vi.mock("@/components/participacion", () => ({ FormularioRsvp: () => null, ListaRegalos: () => null }));

const t = diccionarios.es;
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

// Espía el método de un nodo de ref (showModal, focus, scrollIntoView...).
function espiar(host: Host, metodo: string) {
  const espia = vi.fn();
  (host.props.ref as { current: Record<string, unknown> }).current[metodo] = espia;
  return espia;
}

const seccion = () => requerido(buscarTodos((h) => h.tipo === "section" && String(h.props.className).startsWith("invitation"))[0], "sección");
const sello = (texto: string) => requerido(buscarTodos((h) => h.tipo === "button" && h.props["aria-label"] === texto)[0], "botón táctil");
const botonPorTexto = (texto: string) => buscarTodos((h) => h.tipo === "button" && textoDe(h.hijos) === texto)[0];
const dialogo = () => requerido(buscarTodos((h) => h.tipo === "dialog")[0], "diálogo RSVP");

function montarEvento(evento: typeof carta) {
  montar(() => (
    <Invitation
      slug={evento.slug}
      lang="es"
      t={t}
      titulo={evento.titulo.es}
      padres={evento.padres}
      plantilla={evento.plantilla}
      fecha={evento.fecha}
      lugar={evento.lugar}
      frase={evento.frase.es}
    />
  ));
}

beforeEach(() => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
    frames.push(cb);
    return frames.length;
  });
});

afterEach(() => {
  desmontar();
  vi.unstubAllGlobals();
});

describe("L4 · carta: abrir, confirmar asistencia y volver a cerrar", () => {
  it("tocar el sello abre la carta y muestra 'Volver a cerrar'", () => {
    montarEvento(carta);
    clic(sello(t.openCard));
    ejecutarFrames();

    expect(seccion().props.className).toContain("open");
    expect(botonPorTexto(t.close)).toBeDefined();
    expect(sello(t.openCard).props.inert).toBe(true);
  });

  it("'Confirmar asistencia' abre el diálogo RSVP con la carta abierta", () => {
    montarEvento(carta);
    clic(sello(t.openCard));
    ejecutarFrames();
    const showModal = espiar(dialogo(), "showModal");

    clic(requerido(botonPorTexto(t.rsvp), "Confirmar asistencia (carta abierta)"));
    expect(showModal).toHaveBeenCalledTimes(1);
  });

  it("'Volver a cerrar' cierra la carta y vuelve a dejar el sello disponible", () => {
    montarEvento(carta);
    clic(sello(t.openCard));
    ejecutarFrames();
    clic(requerido(botonPorTexto(t.close), "Volver a cerrar"));
    ejecutarFrames();

    expect(seccion().props.className).not.toContain("open");
    expect(sello(t.openCard).props.inert).toBe(false);
  });
});

describe("L4 · cajita: abrir, ver invitación y volver a cerrar", () => {
  it("tocar el lazo abre la cajita y muestra 'Volver a cerrar'", () => {
    montarEvento(cajita);
    clic(sello(t.openBox));
    ejecutarFrames();

    expect(seccion().props.className).toContain("open");
    expect(botonPorTexto(t.close)).toBeDefined();
  });

  it("'Ver invitación' se desplaza al botón #ver-regalos con la cajita abierta", () => {
    montarEvento(cajita);
    clic(sello(t.openBox));
    ejecutarFrames();

    const scrollIntoView = vi.fn();
    vi.stubGlobal("document", { getElementById: (id: string) => (id === "ver-regalos" ? { scrollIntoView } : null) });
    clic(requerido(botonPorTexto(t.seeInvitation), "Ver invitación"));

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("'Volver a cerrar' cierra la cajita", () => {
    montarEvento(cajita);
    clic(sello(t.openBox));
    ejecutarFrames();
    clic(requerido(botonPorTexto(t.close), "Volver a cerrar"));
    ejecutarFrames();

    expect(seccion().props.className).not.toContain("open");
  });
});
