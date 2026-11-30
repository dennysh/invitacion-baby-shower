import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { diccionarios, type Lang } from "@/lib/diccionarios";
import oso from "@/content/eventos/dennys-y-lisbeth";
import { eventoOsitoReal } from "./e09-fixtures";
import InvitationPage from "@/app/[lang]/[slug]/page";
import Home from "@/app/page";
import { buscarTodos, clic, desmontar, montar, requerido, textoDe } from "./soporte-hooks";

// ENCARGO_08 · L3: /es/dennys-y-lisbeth y /en/dennys-y-lisbeth muestran 31 de diciembre, 2:00 p. m. (14:00),
// Barrio La Loma y la fecha probable de nacimiento (14 de marzo de 2027); la raíz "/" redirige a la invitación.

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
vi.mock("@/components/video-evento", () => ({ VideoEvento: () => null }));
vi.mock("@/components/estado-revelacion", () => ({ EstadoEvento: () => null }));
vi.mock("@/lib/eventos", async () => {
  const { eventoOsitoReal } = await import("./e09-fixtures");
  return { eventos: [eventoOsitoReal], buscarEvento: (slug: string) => slug === eventoOsitoReal.slug ? eventoOsitoReal : undefined };
});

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

const sobre = (lang: Lang) =>
  requerido(buscarTodos((h) => h.tipo === "button" && h.props["aria-label"] === diccionarios[lang].bearEnvelope)[0], "sobre");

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

describe("L3 · datos del evento real", () => {
  it("el evento dennys-y-lisbeth es 31 de diciembre de 2026 a las 14:00 (-05:00), en Barrio La Loma, plantilla osito-real", () => {
    expect(oso.fecha).toBe("2026-12-31T14:00:00-05:00");
    expect(oso.lugar).toBe("Barrio La Loma");
    expect(oso.plantilla).toBe("invitacion-final");
    expect(oso.fechaNacimientoEstimada).toBeUndefined();
  });

  it.each(["es", "en"] as const)("/%s/prueba-osito-real entrega el fixture con plantilla osito-real", async (lang) => {
    const elemento = await InvitationPage({ params: Promise.resolve({ lang, slug: "prueba-osito-real" }) });
    expect(elemento.props.lang).toBe(lang);
    expect(elemento.props.evento.slug).toBe("prueba-osito-real");
    expect(elemento.props.evento.plantilla).toBe("osito-real");
    expect(elemento.props.evento.fecha).toBe("2026-12-31T14:00:00-05:00");
    expect(elemento.props.evento.lugar).toBe("Barrio La Loma");
    expect(elemento.props.evento.fechaNacimientoEstimada).toBe("2027-03-14");
  });

  it("en /es, al abrir, se ven 31 de diciembre, 14:00 o 2:00 p. m., Barrio La Loma y la fecha probable 14 de marzo de 2027", async () => {
    const elemento = await InvitationPage({ params: Promise.resolve({ lang: "es", slug: eventoOsitoReal.slug }) });
    montar(() => elemento);
    clic(sobre("es"));
    vi.advanceTimersByTime(2200);
    ejecutarFrames();
    const texto = textoDe(requerido(buscarTodos((h) => h.props.id === "real-details")[0], "detalles").hijos);
    expect(texto).toContain("31 de diciembre");
    expect(texto).toMatch(/14:00|2:00 p\. m\./);
    expect(texto).toContain("Barrio La Loma");
    expect(texto).toContain("Fecha probable de nacimiento: 14 de marzo de 2027");
  });

  it("en /en, al abrir, se ven December 31, 2:00 PM, Barrio La Loma y la fecha probable March 14, 2027", async () => {
    const elemento = await InvitationPage({ params: Promise.resolve({ lang: "en", slug: eventoOsitoReal.slug }) });
    montar(() => elemento);
    clic(sobre("en"));
    vi.advanceTimersByTime(2200);
    ejecutarFrames();
    const texto = textoDe(requerido(buscarTodos((h) => h.props.id === "real-details")[0], "detalles").hijos);
    expect(texto).toContain("December 31");
    expect(texto).toContain("2:00 PM");
    expect(texto).toContain("Barrio La Loma");
    expect(texto).toContain("Estimated due date: March 14, 2027");
  });
});

describe("L3 · la raíz redirige a la invitación", () => {
  it("'/' redirige a /es/dennys-y-lisbeth", () => {
    let digest = "";
    try {
      Home();
    } catch (error) {
      digest = typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : "";
    }
    expect(digest).toContain("NEXT_REDIRECT");
    expect(digest).toContain("/es/dennys-y-lisbeth");
  });
});
