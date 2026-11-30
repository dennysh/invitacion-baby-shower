import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Revelador } from "@/components/revelador";
import { diccionarios } from "@/lib/diccionarios";
import { CARTA } from "./soporte-regalos";
import { buscarTodos, desmontar, montar, requerido, textoDe } from "./soporte-hooks";

vi.mock("server-only", () => ({}));
vi.mock("react", async (importOriginal) => {
  const original = await importOriginal<typeof import("react")>();
  const arnes = await import("./soporte-hooks");
  return { ...original, useState: arnes.useState, useRef: arnes.useRef, useEffect: arnes.useEffect };
});

const t = diccionarios.es;

beforeEach(() => {
  // El efecto de montaje lee el fragmento de la URL; sin fragmento no toca history.
  vi.stubGlobal("window", { location: { hash: "", pathname: "/revelacion" } });
  montar(() => <Revelador slug={CARTA} t={t} />);
});

afterEach(() => {
  desmontar();
  vi.unstubAllGlobals();
});

describe("L2 · foco inicial del diálogo del revelador", () => {
  const dialogo = () => requerido(buscarTodos((h) => h.tipo === "dialog")[0], "diálogo de confirmación");

  it("el único elemento con foco automático es el botón Cancelar del diálogo", () => {
    const conFoco = buscarTodos((h) => h.props.autoFocus === true);
    expect(conFoco).toHaveLength(1);
    const boton = requerido(conFoco[0], "botón con foco");
    expect(boton.tipo).toBe("button");
    expect(textoDe(boton.hijos)).toBe(t.cancelReveal);
  });

  it("el botón con foco está dentro del diálogo y dentro de un formulario method=dialog (Cancelar cierra sin enviar)", () => {
    const formulario = requerido(
      buscarTodos((h) => h.tipo === "form" && h.props.method === "dialog", dialogo().hijos)[0],
      "formulario method=dialog",
    );
    const dentro = buscarTodos((h) => h.props.autoFocus === true, formulario.hijos);
    expect(dentro).toHaveLength(1);
    expect(textoDe(requerido(dentro[0], "botón con foco").hijos)).toBe(t.cancelReveal);
  });

  it("el botón de confirmar (Revelar ahora dentro del diálogo) no toma el foco", () => {
    const confirmar = buscarTodos((h) => h.tipo === "button" && h.props.disabled !== undefined, dialogo().hijos)[0];
    expect(confirmar).toBeDefined();
    expect(confirmar?.props.autoFocus).toBeUndefined();
  });
});
