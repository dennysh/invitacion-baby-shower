import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PaginaInvitacion } from "@/components/pagina-invitacion";
import { diccionarios, type Lang } from "@/lib/diccionarios";
import { esquemaEvento, type Evento } from "@/lib/esquema-evento";
import carta from "@/content/eventos/ana-y-leo-carta";
import cajita from "@/content/eventos/ana-y-leo-cajita";
import { eventoOsitoReal } from "./e09-fixtures";
import * as paginaRegalos from "@/app/[lang]/[slug]/regalos/page";
import { buscarTodos, clic, desmontar, montar, requerido, textoDe } from "./soporte-hooks";

// ENCARGO_08 · L4: las plantillas carta, cajita y oso siguen funcionando junto a osito-real, y la página de regalos
// de cada evento responde en es y en. La plantilla "oso" ya no es la del evento real: se prueba con una copia del esquema.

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
vi.mock("@/components/participacion", () => ({
  FormularioRsvp: () => null,
  ListaRegalos: () => ({ type: "section", props: { id: "lista-marca", children: "Regalos" } }),
}));
vi.mock("@/components/video-evento", () => ({ VideoEvento: () => null }));
vi.mock("@/components/estado-revelacion", () => ({ EstadoEvento: () => null }));
vi.mock("@/lib/eventos", async () => {
  const { eventoOsitoReal } = await import("./e09-fixtures");
  const carta = (await import("@/content/eventos/ana-y-leo-carta")).default;
  const cajita = (await import("@/content/eventos/ana-y-leo-cajita")).default;
  const eventos = [carta, cajita, eventoOsitoReal];
  return { eventos, buscarEvento: (slug: string) => eventos.find((evento) => evento.slug === slug) };
});

const { default: PaginaRegalos } = paginaRegalos;
const osoClasico = esquemaEvento.parse({ ...eventoOsitoReal, plantilla: "oso" });
const EVENTOS: Array<[string, Evento]> = [
  ["carta", carta],
  ["cajita", cajita],
  ["oso", osoClasico],
];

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

// Control que abre cada plantilla: sello de la carta, lazo de la cajita, sobre del oso.
function controlDeApertura(plantilla: string, lang: Lang) {
  const d = diccionarios[lang];
  const etiqueta = plantilla === "carta" ? d.openCard : plantilla === "cajita" ? d.openBox : d.bearEnvelope;
  return requerido(buscarTodos((h) => h.tipo === "button" && h.props["aria-label"] === etiqueta)[0], `control de ${plantilla}`);
}

beforeEach(() => {
  frames = [];
  vi.stubGlobal("window", { setInterval: vi.fn(() => 1), clearInterval: vi.fn(), matchMedia: vi.fn(() => ({ matches: false })) });
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
    frames.push(cb);
    return frames.length;
  });
});

afterEach(() => {
  desmontar();
  vi.unstubAllGlobals();
});

describe("L4 · carta, cajita y oso renderizan y se abren", () => {
  it.each(EVENTOS)("%s (es): la página se monta cerrada y al abrir enlaza a la lista de regalos", (plantilla, evento) => {
    montar(() => <PaginaInvitacion evento={evento} lang="es" />);
    expect(buscarTodos((h) => h.tipo === "main")).toHaveLength(1);
    clic(controlDeApertura(plantilla, "es"));
    ejecutarFrames();
    const enlace = requerido(buscarTodos((h) => h.props.id === "ver-regalos")[0], "enlace de regalos");
    expect(enlace.props.href).toBe(`/es/${evento.slug}/regalos`);
    expect(textoDe(enlace.hijos)).toBe(diccionarios.es.seeGiftList);
  });

  it.each(EVENTOS)("%s (en): al abrir muestra el RSVP y el enlace a regalos en inglés", (plantilla, evento) => {
    montar(() => <PaginaInvitacion evento={evento} lang="en" />);
    clic(controlDeApertura(plantilla, "en"));
    ejecutarFrames();
    const enlace = requerido(buscarTodos((h) => h.props.id === "ver-regalos")[0], "enlace de regalos");
    expect(enlace.props.href).toBe(`/en/${evento.slug}/regalos`);
    expect(textoDe(enlace.hijos)).toBe("See gift list");
    expect(buscarTodos((h) => h.tipo === "button" && h.props.className === "dialog-action")).toHaveLength(1);
  });

  it("carta y cajita mantienen sus secciones visibles desde el inicio; el oso no", () => {
    for (const [plantilla, evento] of [EVENTOS[0], EVENTOS[1]]) {
      montar(() => <PaginaInvitacion evento={evento} lang="es" />);
      const contenedor = requerido(buscarTodos((h) => h.tipo === "div" && "hidden" in h.props && buscarTodos((x) => x.props.id === "lista-marca" || x.props.id === "gracias", h.hijos).length > 0)[0], plantilla);
      expect(contenedor.props.hidden, plantilla).toBe(false);
    }
    montar(() => <PaginaInvitacion evento={osoClasico} lang="es" />);
    const oculto = requerido(buscarTodos((h) => h.tipo === "div" && "hidden" in h.props && h.props["aria-hidden"] === true && h.props.inert === true)[0], "oso oculto");
    expect(oculto.props.hidden).toBe(true);
  });

  it("el osito real (dennys-y-lisbeth) también se abre y enlaza a regalos", () => {
    // El osito tarda 2,2 s en abrirse: se avanza el reloj falso.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    montar(() => <PaginaInvitacion evento={eventoOsitoReal} lang="es" />);
    expect(buscarTodos((h) => h.props.id === "ver-regalos")).toHaveLength(0);
    clic(controlDeApertura("osito-real", "es"));
    vi.advanceTimersByTime(2200);
    ejecutarFrames();
    expect(requerido(buscarTodos((h) => h.props.id === "ver-regalos")[0], "enlace de regalos").props.href).toBe("/es/prueba-osito-real/regalos");
    vi.useRealTimers();
  });
});

describe("L4 · la página de regalos responde en es y en", () => {
  it.each(EVENTOS.flatMap(([, evento]) => (["es", "en"] as const).map((lang) => [evento.slug, lang, evento] as const)))(
    "/%s/%s/regalos: título de la lista, vuelta a la invitación y lista de regalos",
    async (slug, lang, evento) => {
      const elemento = await PaginaRegalos({ params: Promise.resolve({ lang, slug }) });
      montar(() => elemento);
      const titulo = requerido(buscarTodos((h) => h.tipo === "h1")[0], "título de regalos");
      expect(textoDe(titulo.hijos)).toBe(diccionarios[lang].giftList);
      const volver = requerido(buscarTodos((h) => h.tipo === "a" && h.props.className === "gift-link")[0], "vuelta");
      expect(volver.props.href).toBe(`/${lang}/${evento.slug}`);
      expect(buscarTodos((h) => h.props.id === "lista-marca")).toHaveLength(1);
    },
  );
});
