import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRef } from "react";
import { HojaAporte } from "@/components/invitacion-final/hoja-aporte";
import { PanelRegalos } from "@/components/invitacion-final/panel-regalos";
import { datosInvitacionFinal } from "@/components/pagina-invitacion-final";
import { esquemaEvento } from "@/lib/esquema-evento";
import { buscarTodos, desmontar, montar, requerido, textoDe } from "./soporte-hooks";
import { enfocados, pulsar, reiniciarFoco, turno } from "./e10-soporte-dom";

vi.mock("server-only", () => ({}));
// Mismo arnés que el resto de pruebas de cliente, más useCallback y refs con foco observable (e10-soporte-dom).
vi.mock("react", async (importOriginal) => {
  const original = await importOriginal<typeof import("react")>();
  const dom = await import("./e10-soporte-dom");
  return { ...original, useState: dom.useState, useEffect: dom.useEffect, useRef: dom.useRef, useCallback: dom.useCallback };
});

const SLUG = "fixture-vuelta1";
const CLAVE_RESERVAS = `reservas:${SLUG}`;
const DIRECCION = "Calle Ficticia 123, Quito";
const RESERVA = { id: "7f1c2e3a-0000-4000-8000-000000000001", token: "token-ficticio", giftId: "panales-fixture", monto: 10, correo: "", amazon: "", vence: "2099-01-01T00:00:00.000Z" };

const fixture = esquemaEvento.parse({
  slug: SLUG,
  tipo: "baby_shower",
  padres: "Ada y Turing",
  titulo: { es: "Bienvenida", en: "Welcome" },
  frase: { es: "Una celebración", en: "A celebration" },
  fecha: "2027-05-10T14:00:00-05:00",
  plantilla: "invitacion-final",
  idioma: "es",
  entrega: { modo: "direccion", direccion: DIRECCION },
  regalos: [
    { id: "panales-fixture", nombre: { es: "Pañales", en: "Diapers" }, precio: 10, tipo: "producto", tiendas: [{ farmacia: "fybeca", url: "https://fybeca.com/buscar/panales" }] },
    { id: "mantita-fixture", nombre: { es: "Mantita", en: "Blanket" }, precio: 12, tipo: "producto", tiendas: [{ farmacia: "pharmacys", url: "https://pharmacys.com.ec/buscar/manta" }] },
  ],
  aportes: {
    deuna: { qr: "/assets/fixture-qr.png" },
    transferencia: { banco: "Banco de Prueba", tipo: { es: "Ahorros", en: "Savings" }, numero: "1234567890", titular: "Persona Ficticia" },
    paypal: "https://paypal.me/personaficticia",
  },
});

type Llamada = { url: string; metodo: string };
type Respuesta = () => Promise<Response>;
let almacen: Map<string, string>;
let llamadas: Llamada[];

/** Red falsa: /regalos marca el primer regalo como reservado; /consulta responde con lo que indique el caso. */
function instalarRed(consulta: Respuesta, transferencia?: Respuesta) {
  llamadas = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push({ url, metodo: init?.method ?? "GET" });
      if (url.endsWith("/regalos")) return new Response(JSON.stringify({ regalos: [{ id: "panales-fixture", estado: "reservado" }] }), { status: 200 });
      if (url.endsWith("/consulta")) return consulta();
      if (url.endsWith("/aportes/transferencia") && transferencia) return transferencia();
      return new Response("{}", { status: 404 });
    }),
  );
}
const consultas = () => llamadas.filter((l) => l.url.endsWith("/consulta")).length;

const datos = (lang: "es" | "en") => datosInvitacionFinal(fixture, lang, "regalos");
const botonReservar = () => buscarTodos((h) => h.tipo === "button" && h.props.className === "gift-reserve")[0];
const botonPorTexto = (texto: string) => buscarTodos((h) => h.tipo === "button" && textoDe(h.hijos) === texto)[0];
const direccionMostrada = () => buscarTodos((h) => h.props.className === "gift-address")[0];

/** Monta el panel, espera el estado del servidor y abre la reserva guardada (reabrir tras recargar). */
async function reabrirReserva(lang: "es" | "en") {
  almacen.set(CLAVE_RESERVAS, JSON.stringify([RESERVA]));
  montar(() => (
    <PanelRegalos datos={datos(lang)} activo etiquetaRetorno="Volver" onVolver={() => undefined} cargarImagenes={false} refVolver={createRef<HTMLButtonElement>()} />
  ));
  await vi.waitFor(() => expect(botonReservar()?.props["aria-pressed"]).toBe(true));
  pulsar(requerido(botonReservar(), "botón de reservar"));
  await turno();
}

beforeEach(() => {
  almacen = new Map();
  reiniciarFoco();
  vi.stubGlobal("localStorage", {
    getItem: (clave: string) => almacen.get(clave) ?? null,
    setItem: (clave: string, valor: string) => {
      almacen.set(clave, String(valor));
    },
  });
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined });
});

afterEach(() => {
  desmontar();
  vi.unstubAllGlobals();
});

describe("ENCARGO 10 · vuelta 1 · reabrir una reserva en modo direccion", () => {
  const errores: Array<[string, Respuesta]> = [
    ["HTTP 409 (reserva no vigente)", () => Promise.resolve(new Response(JSON.stringify({ error: "not_available" }), { status: 409 }))],
    ["HTTP 500", () => Promise.resolve(new Response(JSON.stringify({ error: "server_error" }), { status: 500 }))],
    ["red caída", () => Promise.reject(new TypeError("fetch failed"))],
    ["JSON inválido en una respuesta 200", () => Promise.resolve(new Response("<html>mantenimiento</html>", { status: 200 }))],
  ];

  it.each(["es", "en"] as const)("mientras carga no muestra instrucciones de evento (%s)", async (lang) => {
    instalarRed(() => new Promise<Response>(() => undefined));
    await reabrirReserva(lang);
    const dic = datos(lang).dic;
    expect(textoDe()).toContain(dic.entregaCargando);
    expect(textoDe()).not.toContain(dic.entregaEvento);
    expect(textoDe()).not.toContain(DIRECCION);
    expect(consultas()).toBe(1);
  });

  it.each(
    ["es", "en"].flatMap((lang) => errores.map(([caso, respuesta]) => [lang, caso, respuesta] as const)),
  )("%s · %s: muestra error con Reintentar y nunca el texto del modo evento", async (lang, _caso, respuesta) => {
    instalarRed(respuesta);
    await reabrirReserva(lang as "es" | "en");
    const dic = datos(lang as "es" | "en").dic;
    await vi.waitFor(() => expect(textoDe()).toContain(dic.entregaError));
    expect(textoDe()).toContain(dic.entregaReintentar);
    expect(textoDe()).not.toContain(dic.entregaEvento);
    expect(textoDe()).not.toContain(DIRECCION);
    expect(textoDe()).not.toContain(dic.entregaCargando);
  });

  it("los textos de error y de reintento son los de es/en", async () => {
    instalarRed(() => Promise.resolve(new Response("", { status: 500 })));
    await reabrirReserva("es");
    await vi.waitFor(() => expect(textoDe()).toContain("No pudimos consultar la entrega"));
    expect(textoDe()).toContain("Reintentar");
  });

  it("Reintentar vuelve a consultar y, con una respuesta válida, muestra la dirección", async () => {
    let intentos = 0;
    instalarRed(() => {
      intentos += 1;
      return Promise.resolve(intentos === 1 ? new Response("", { status: 500 }) : new Response(JSON.stringify({ entrega: { modo: "direccion", direccion: DIRECCION } }), { status: 200 }));
    });
    await reabrirReserva("es");
    await vi.waitFor(() => expect(textoDe()).toContain("Reintentar"));
    pulsar(requerido(botonPorTexto(datos("es").dic.entregaReintentar), "botón Reintentar"));
    await vi.waitFor(() => expect(textoDe()).toContain(DIRECCION));
    // El arnés no agrupa setState como React: Reintentar puede disparar la consulta más de una vez. Lo que importa es que se vuelva a consultar.
    expect(consultas()).toBeGreaterThanOrEqual(2);
    expect(llamadas.filter((l) => l.url.endsWith("/consulta")).every((l) => l.metodo === "POST")).toBe(true);
  });

  it("respuesta válida sin dirección muestra el texto del modo evento (es/en) y ningún botón de copiar", async () => {
    for (const lang of ["es", "en"] as const) {
      desmontar();
      instalarRed(() => Promise.resolve(new Response("{}", { status: 200 })));
      await reabrirReserva(lang);
      const dic = datos(lang).dic;
      await vi.waitFor(() => expect(textoDe()).toContain(dic.entregaEvento));
      expect(textoDe()).not.toContain(dic.entregaError);
      expect(textoDe()).not.toContain(dic.entregaCopiar);
      expect(direccionMostrada()).toBeUndefined();
    }
  });

  it("respuesta válida con dirección la muestra con botón copiar que escribe en el portapapeles", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    instalarRed(() => Promise.resolve(new Response(JSON.stringify({ entrega: { modo: "direccion", direccion: DIRECCION } }), { status: 200 })));
    await reabrirReserva("es");
    const dic = datos("es").dic;
    await vi.waitFor(() => expect(textoDe()).toContain(DIRECCION));
    expect(textoDe()).toContain(dic.entregaDireccion);
    expect(textoDe()).not.toContain(dic.entregaEvento);
    expect(textoDe()).not.toContain(dic.entregaError);
    pulsar(requerido(botonPorTexto(dic.entregaCopiar), "botón copiar dirección"));
    await turno();
    expect(writeText).toHaveBeenCalledWith(DIRECCION);
  });
});

describe("ENCARGO 10 · vuelta 1 · Mostrar datos en la hoja de aporte", () => {
  const transferencia = () =>
    Promise.resolve(new Response(JSON.stringify({ transferencia: { banco: "Banco de Prueba", tipo: { es: "Ahorros", en: "Savings" }, numero: "1234567890", titular: "Persona Ficticia" } }), { status: 200 }));
  const regionAriaLive = () => requerido(buscarTodos((h) => h.props["aria-live"] === "polite")[0], "región aria-live");
  const datosRevelados = () => buscarTodos((h) => h.tipo === "dl");

  it("antes del toque no hay datos de transferencia en el árbol, y existe una región aria-live vacía", () => {
    instalarRed(() => Promise.resolve(new Response("{}", { status: 200 })), transferencia);
    montar(() => <HojaAporte datos={datos("es")} onCerrar={() => undefined} />);
    expect(textoDe()).not.toContain("1234567890");
    expect(textoDe()).not.toContain("Persona Ficticia");
    expect(datosRevelados()).toHaveLength(0);
    expect(textoDe(regionAriaLive().hijos)).toBe("");
    expect(enfocados).toHaveLength(0);
    expect(llamadas).toHaveLength(0);
  });

  it("tras Mostrar datos el foco queda en el contenido revelado (no en body) y la región aria-live lo anuncia", async () => {
    instalarRed(() => Promise.resolve(new Response("{}", { status: 200 })), transferencia);
    montar(() => <HojaAporte datos={datos("es")} onCerrar={() => undefined} />);
    pulsar(requerido(botonPorTexto(datos("es").dic.aporteMostrar), "botón Mostrar datos"));
    await vi.waitFor(() => expect(datosRevelados()).toHaveLength(1));

    const dl = requerido(datosRevelados()[0], "lista de datos");
    expect(textoDe()).toContain("1234567890");
    expect(dl.props.tabIndex).toBe(-1);
    // El único elemento enfocado es la lista de datos (el mismo nodo al que apunta su ref).
    expect(enfocados).toHaveLength(1);
    expect(enfocados[0]).toBe((dl.props.ref as { current: unknown }).current);
    expect(textoDe(regionAriaLive().hijos)).toBe(datos("es").dic.aporteDatosMostrados);
  });

  it("en inglés el anuncio de la región aria-live usa el texto en inglés", async () => {
    instalarRed(() => Promise.resolve(new Response("{}", { status: 200 })), transferencia);
    montar(() => <HojaAporte datos={datos("en")} onCerrar={() => undefined} />);
    pulsar(requerido(botonPorTexto(datos("en").dic.aporteMostrar), "botón Show details"));
    await vi.waitFor(() => expect(datosRevelados()).toHaveLength(1));
    expect(textoDe(regionAriaLive().hijos)).toBe(datos("en").dic.aporteDatosMostrados);
  });

  it("si la transferencia falla no revela datos, no mueve el foco y muestra el error", async () => {
    instalarRed(() => Promise.resolve(new Response("{}", { status: 200 })), () => Promise.resolve(new Response("{}", { status: 500 })));
    montar(() => <HojaAporte datos={datos("es")} onCerrar={() => undefined} />);
    pulsar(requerido(botonPorTexto(datos("es").dic.aporteMostrar), "botón Mostrar datos"));
    await vi.waitFor(() => expect(textoDe()).toContain(datos("es").dic.aporteErrorDatos));
    expect(datosRevelados()).toHaveLength(0);
    expect(textoDe()).not.toContain("1234567890");
    expect(enfocados).toHaveLength(0);
  });
});
