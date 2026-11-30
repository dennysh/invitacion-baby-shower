import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Invitation } from "@/components/invitation";
import { diccionarios } from "@/lib/diccionarios";
import oso from "@/content/eventos/dennys-y-lisbeth";
import { buscarTodos, clic, desmontar, montar, requerido, textoDe, type Host } from "./soporte-hooks";

vi.mock("server-only", () => ({}));
vi.mock("react", async (importOriginal) => {
  const original = await importOriginal<typeof import("react")>();
  const arnes = await import("./soporte-hooks");
  return { ...original, useState: arnes.useState, useRef: arnes.useRef, useEffect: arnes.useEffect };
});
// Imagen sustituida por un nodo <img> plano: el arnés solo entiende elementos de host y componentes.
vi.mock("next/image", () => ({
  default: (props: { src: string; alt: string }) => ({ type: "img", props: { src: props.src, alt: props.alt } }),
}));
vi.mock("@/components/countdown", () => ({ Countdown: () => null }));
vi.mock("@/components/participacion", () => ({ FormularioRsvp: () => null, ListaRegalos: () => null }));

const t = diccionarios.es;
let frames: Array<() => void> = [];

// requestAnimationFrame se ejecuta a mano para que el foco ocurra cuando lo decide el test.
function ejecutarFrames() {
  // El arnés da a cada ref de host un objeto sin focus(): se le añade uno vacío salvo que el test ya espíe.
  for (const host of buscarTodos((h) => h.props.ref !== undefined)) {
    const ref = host.props.ref as { current?: Record<string, unknown> | null };
    if (ref.current && !("focus" in ref.current)) ref.current.focus = vi.fn();
  }
  const pendientes = frames;
  frames = [];
  pendientes.forEach((cb) => cb());
}

// Sustituye el focus() del nodo real (no hay DOM en el entorno de pruebas) y devuelve el espía.
function espiarFoco(host: Host) {
  const foco = vi.fn();
  (host.props.ref as { current: { focus: unknown } }).current.focus = foco;
  return foco;
}

const sobre = () => requerido(buscarTodos((h) => h.tipo === "button" && h.props["aria-label"] === t.bearEnvelope)[0], "sobre");
const botonAbrir = () => requerido(buscarTodos((h) => h.tipo === "button" && textoDe(h.hijos) === t.bearOpen)[0], "botón Toca para abrir");
const botonVolver = () => buscarTodos((h) => h.tipo === "button" && textoDe(h.hijos) === t.bearReplay)[0];
const tarjeta = () => requerido(buscarTodos((h) => h.props.id === "oso-invitacion")[0], "tarjeta de la invitación");
const titulo = () => requerido(buscarTodos((h) => h.tipo === "h1")[0], "título h1");
const seccion = () => requerido(buscarTodos((h) => h.tipo === "section" && String(h.props.className).startsWith("invitation"))[0], "sección");

beforeEach(() => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
    frames.push(cb);
    return frames.length;
  });
  montar(() => (
    <Invitation
      slug={oso.slug}
      lang="es"
      t={t}
      titulo={oso.titulo.es}
      padres={oso.padres}
      plantilla="oso"
      fecha={oso.fecha}
      lugar={oso.lugar}
      saludo={oso.saludo?.es}
      bebe={oso.bebe?.es}
      frase={oso.frase.es}
      subfrase={oso.subfrase?.es}
      cierre={oso.cierre?.es}
    />
  ));
});

afterEach(() => {
  desmontar();
  vi.unstubAllGlobals();
});

describe("L1 · tocar el sobre o el botón abre la invitación", () => {
  it("al inicio la invitación está cerrada: sobre y botón con aria-expanded=false y la tarjeta oculta", () => {
    expect(sobre().props["aria-expanded"]).toBe(false);
    expect(botonAbrir().props["aria-expanded"]).toBe(false);
    expect(tarjeta().props["aria-hidden"]).toBe(true);
    expect(tarjeta().props.inert).toBe(true);
    expect(seccion().props.className).not.toContain("open");
    expect(botonVolver()).toBeUndefined();
  });

  it("tocar el sobre abre la invitación, pone aria-expanded=true y mueve el foco al título", () => {
    const foco = espiarFoco(titulo());
    clic(sobre());
    ejecutarFrames();

    expect(tarjeta().props["aria-hidden"]).toBe(false);
    expect(tarjeta().props.inert).toBe(false);
    expect(seccion().props.className).toContain("open");
    expect(sobre().props["aria-expanded"]).toBe(true);
    expect(botonAbrir().props["aria-expanded"]).toBe(true);
    expect(foco).toHaveBeenCalledTimes(1);
    expect(foco).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("tocar el botón 'Toca para abrir' también abre la invitación", () => {
    const foco = espiarFoco(titulo());
    clic(botonAbrir());
    ejecutarFrames();

    expect(seccion().props.className).toContain("open");
    expect(sobre().props["aria-expanded"]).toBe(true);
    expect(botonAbrir().props["aria-expanded"]).toBe(true);
    expect(foco).toHaveBeenCalledTimes(1);
  });

  it("con la invitación abierta, la portada queda oculta para tecnologías de asistencia", () => {
    clic(sobre());
    ejecutarFrames();
    const bienvenida = requerido(buscarTodos((h) => h.props.className === "oso-welcome")[0], "bienvenida");
    expect(bienvenida.props["aria-hidden"]).toBe(true);
    expect(bienvenida.props.inert).toBe(true);
  });
});

describe("L1 · 'Volver a ver la sorpresa' cierra la invitación", () => {
  it("aparece solo con la invitación abierta", () => {
    expect(botonVolver()).toBeUndefined();
    clic(sobre());
    ejecutarFrames();
    expect(botonVolver()).toBeDefined();
  });

  it("cierra la invitación, restaura aria-expanded=false y devuelve el foco al botón de la portada", () => {
    clic(sobre());
    ejecutarFrames();
    const focoBoton = espiarFoco(botonAbrir());

    clic(requerido(botonVolver(), "Volver a ver la sorpresa"));
    ejecutarFrames();

    expect(seccion().props.className).not.toContain("open");
    expect(tarjeta().props["aria-hidden"]).toBe(true);
    expect(tarjeta().props.inert).toBe(true);
    expect(sobre().props["aria-expanded"]).toBe(false);
    expect(botonAbrir().props["aria-expanded"]).toBe(false);
    expect(botonVolver()).toBeUndefined();
    expect(focoBoton).toHaveBeenCalledTimes(1);
  });

  it("se puede volver a abrir tras cerrar", () => {
    clic(botonAbrir());
    ejecutarFrames();
    clic(requerido(botonVolver(), "Volver a ver la sorpresa"));
    ejecutarFrames();
    clic(sobre());
    ejecutarFrames();

    expect(seccion().props.className).toContain("open");
    expect(sobre().props["aria-expanded"]).toBe(true);
  });
});

describe("L1 · operación con teclado", () => {
  it("sobre y botón son <button type=\"button\"> nativos: Enter y Espacio disparan su clic", () => {
    for (const boton of [sobre(), botonAbrir()]) {
      expect(boton.tipo).toBe("button");
      expect(boton.props.type).toBe("button");
      expect(boton.props.tabIndex).toBeUndefined();
    }
  });

  it("el sobre va antes que el botón en el orden de tabulación", () => {
    const botones = buscarTodos((h) => h.tipo === "button");
    expect(botones.indexOf(sobre())).toBeGreaterThanOrEqual(0);
    expect(botones.indexOf(sobre())).toBeLessThan(botones.indexOf(botonAbrir()));
  });

  it("no hay elementos que no sean botón con clic en la portada (nada inaccesible por teclado)", () => {
    const sinBoton = buscarTodos((h) => typeof h.props.onClick === "function" && h.tipo !== "button");
    expect(sinBoton).toHaveLength(0);
  });

  it("el título tiene tabIndex -1 solo para recibir foco al abrir, no entra en la tabulación", () => {
    expect(titulo().props.tabIndex).toBe(-1);
  });

  it("el sobre tiene nombre accesible y controla la tarjeta por aria-controls", () => {
    expect(sobre().props["aria-label"]).toBe(t.bearEnvelope);
    expect(sobre().props["aria-controls"]).toBe("oso-invitacion");
    expect(botonAbrir().props["aria-controls"]).toBe("oso-invitacion");
  });
});
