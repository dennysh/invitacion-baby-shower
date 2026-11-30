import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoEvento } from "@/components/video-evento";
import { diccionarios } from "@/lib/diccionarios";
import { CAJITA, CARTA } from "./soporte-regalos";
import { buscarTodos, clic, desmontar, montar, requerido, textoDe } from "./soporte-hooks";

vi.mock("server-only", () => ({}));
// Los hooks de cliente se ejecutan con el arnés de soporte-hooks; renderToStaticMarkup usa los valores iniciales.
vi.mock("react", async (importOriginal) => {
  const original = await importOriginal<typeof import("react")>();
  const arnes = await import("./soporte-hooks");
  return { ...original, useState: arnes.useState, useRef: arnes.useRef, useEffect: arnes.useEffect };
});

type Props = Parameters<typeof VideoEvento>[0];

const t = diccionarios.es;
const FECHA = "2027-03-01T19:00:00-05:00";
const VIDEO = "https://youtu.be/PresSint001";
const EN_VIVO = "https://www.youtube.com/live/EnVivoSint1";
const CLAVE = `eventos:video:${CARTA}`;
const ORIGEN_OK = "https://www.youtube-nocookie.com";

type Escucha = (evento: { origin: string; source: unknown; data: unknown }) => void;
let almacen: Map<string, string>;
let escuchas: Set<Escucha>;

function vista(extra: Partial<Props> = {}): Props {
  return { slug: CARTA, video: VIDEO, live: undefined, fecha: FECHA, lang: "es", t, ...extra };
}

/** Monta y deja correr los efectos iniciales (el primer efecto lee localStorage en un setTimeout 0). */
function montarVista(extra: Partial<Props> = {}) {
  const montaje = montar(() => <VideoEvento {...vista(extra)} />);
  vi.advanceTimersByTime(0);
  return montaje;
}

const botonAbrir = () =>
  requerido(buscarTodos((h) => h.tipo === "button" && h.props.className === "dialog-action")[0], "botón de presentación");
const botonesPoster = () => buscarTodos((h) => h.tipo === "button" && h.props.className === "video-poster");
const iframes = () => buscarTodos((h) => h.tipo === "iframe");
const dialogo = () => requerido(buscarTodos((h) => h.tipo === "dialog")[0], "diálogo");

/** Abre el diálogo y pulsa el póster: devuelve el iframe ya cargado y su ventana falsa. */
function reproducirPresentacion() {
  montarVista();
  clic(botonAbrir());
  clic(requerido(botonesPoster()[0], "póster"));
  const iframe = requerido(iframes()[0], "iframe");
  const ref = iframe.props.ref as { current: { contentWindow: unknown } };
  return { iframe, ventana: ref.current.contentWindow };
}

function emitir(origin: string, source: unknown, data: unknown) {
  for (const escucha of [...escuchas]) escucha({ origin, source, data });
}

const FIN = JSON.stringify({ event: "onStateChange", info: 0 });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-03-01T12:00:00-05:00") });
  almacen = new Map();
  escuchas = new Set();
  vi.stubGlobal("localStorage", {
    getItem: (clave: string) => almacen.get(clave) ?? null,
    setItem: (clave: string, valor: string) => {
      almacen.set(clave, String(valor));
    },
  });
  vi.stubGlobal("window", {
    addEventListener: (tipo: string, escucha: Escucha) => {
      if (tipo === "message") escuchas.add(escucha);
    },
    removeEventListener: (tipo: string, escucha: Escucha) => {
      if (tipo === "message") escuchas.delete(escucha);
    },
  });
});

afterEach(() => {
  desmontar();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("L4 · botón de presentación según video_url", () => {
  it.each([
    ["sin video_url", undefined],
    ["con una URL que no es de YouTube", "https://vimeo.com/123456789"],
  ])("%s no muestra botón de presentación", (_descripcion, video) => {
    const html = renderToStaticMarkup(<VideoEvento {...vista({ video })} />);
    expect(html).not.toContain(t.presentation);
    expect(html).not.toContain("dialog-action");
    expect(html).not.toContain("<dialog");
  });

  it("sin youtube_live_url no hay sección En vivo", () => {
    const html = renderToStaticMarkup(<VideoEvento {...vista({ live: undefined })} />);
    expect(html).not.toContain(`<h2>${t.live}</h2>`);
  });

  it("el primer render del directo muestra la fecha de inicio y ningún iframe ni dominio de YouTube", () => {
    const html = renderToStaticMarkup(<VideoEvento {...vista({ live: EN_VIVO })} />);
    expect(html).toContain(`<h2>${t.live}</h2>`);
    expect(html).toContain(t.starts);
    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("youtube");
  });
});

describe("L4 · localStorage 'visto' cambia el botón", () => {
  it("sin marca previa el botón dice Ver presentación", () => {
    montarVista();
    expect(textoDe()).toContain(t.presentation);
    expect(textoDe()).not.toContain(t.replay);
  });

  it("con la marca guardada para este evento el botón dice Volver a ver", () => {
    almacen.set(CLAVE, "visto");
    montarVista();
    expect(textoDe()).toContain(t.replay);
    expect(textoDe()).not.toContain(t.presentation);
  });

  it("la marca de otro evento no cambia este botón", () => {
    almacen.set(`eventos:video:${CAJITA}`, "visto");
    montarVista();
    expect(textoDe()).toContain(t.presentation);
  });

  it("si localStorage lanza un error, el botón se muestra igual", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("almacenamiento bloqueado");
      },
      setItem: () => {
        throw new Error("almacenamiento bloqueado");
      },
    });
    montarVista();
    expect(textoDe()).toContain(t.presentation);
  });

  it("un mensaje de fin de YouTube desde el iframe marca el video como visto", () => {
    const { ventana } = reproducirPresentacion();
    emitir(ORIGEN_OK, ventana, FIN);
    expect(almacen.get(CLAVE)).toBe("visto");
    expect(textoDe()).toContain(t.replay);
  });

  it("el formato infoDelivery con playerState 0 también marca el video como visto", () => {
    const { ventana } = reproducirPresentacion();
    emitir(ORIGEN_OK, ventana, { event: "infoDelivery", info: { playerState: 0 } });
    expect(almacen.get(CLAVE)).toBe("visto");
  });

  it.each([
    ["un origen que no es youtube-nocookie", "https://www.youtube.com", true, FIN],
    ["una ventana distinta al iframe", ORIGEN_OK, false, FIN],
    ["un estado distinto de fin (reproduciendo)", ORIGEN_OK, true, JSON.stringify({ event: "onStateChange", info: 1 })],
  ])("no marca visto con %s", (_descripcion, origen, ventanaDelIframe, datos) => {
    const { ventana } = reproducirPresentacion();
    emitir(origen, ventanaDelIframe ? ventana : {}, datos);
    expect(almacen.has(CLAVE)).toBe(false);
  });

  // Comportamiento acordado en el encargo: al terminar O CERRAR el video se guarda "visto".
  it("cerrar el diálogo sin reproducir también marca el video como visto (acordado)", () => {
    montarVista();
    clic(botonAbrir());
    const onClose = dialogo().props.onClose as () => void;
    onClose();
    expect(almacen.get(CLAVE)).toBe("visto");
    expect(textoDe()).toContain(t.replay);
  });
});

describe("L4 · el iframe aparece solo después de pulsar", () => {
  it("abrir el diálogo muestra el póster y ningún iframe", () => {
    montarVista();
    expect(iframes()).toHaveLength(0);
    clic(botonAbrir());
    expect(iframes()).toHaveLength(0);
    expect(botonesPoster()).toHaveLength(1);
    expect(textoDe()).toContain(t.play);
  });

  it("pulsar el póster carga youtube-nocookie con el id del video y sin autoplay", () => {
    const { iframe } = reproducirPresentacion();
    const src = String(iframe.props.src);
    expect(src.startsWith("https://www.youtube-nocookie.com/embed/PresSint001")).toBe(true);
    expect(src.includes("youtube.com")).toBe(false);
    expect(String(iframe.props.allow).includes("autoplay")).toBe(false);
    expect(iframe.props.referrerPolicy).toBe("strict-origin-when-cross-origin");
  });

  it("el directo tampoco carga el iframe hasta pulsar el póster", () => {
    vi.setSystemTime(new Date("2027-03-01T18:30:00-05:00"));
    montarVista({ video: undefined, live: EN_VIVO });
    expect(botonesPoster()).toHaveLength(1);
    expect(iframes()).toHaveLength(0);

    clic(requerido(botonesPoster()[0], "póster del directo"));
    const src = String(requerido(iframes()[0], "iframe del directo").props.src);
    expect(src.startsWith("https://www.youtube-nocookie.com/embed/EnVivoSint1")).toBe(true);
  });
});
