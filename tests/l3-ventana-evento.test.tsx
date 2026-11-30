import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VideoEvento } from "@/components/video-evento";
import { EstadoEvento } from "@/components/estado-revelacion";
import { diccionarios } from "@/lib/diccionarios";
import { consultarEstadoEvento, ventanaEvento } from "@/lib/video";
import { CARTA } from "./soporte-regalos";
import { desmontar, montar, textoDe } from "./soporte-hooks";

vi.mock("server-only", () => ({}));
vi.mock("react", async (importOriginal) => {
  const original = await importOriginal<typeof import("react")>();
  const arnes = await import("./soporte-hooks");
  return { ...original, useState: arnes.useState, useRef: arnes.useRef, useEffect: arnes.useEffect };
});

const t = diccionarios.es;
// Evento: 1 de marzo de 2027, 19:00 en Ecuador (UTC-05:00, sin horario de verano).
const FECHA = "2027-03-01T19:00:00-05:00";
const EN_VIVO = "https://www.youtube.com/live/EnVivoSint1";
const UNA_HORA = 3_600_000;
const ZONA_ORIGINAL = process.env.TZ;

const ecuador = (fecha: string) => new Date(fecha).getTime();

beforeEach(() => {
  // El efecto de message del iframe usa window; aquí solo importa que exista.
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined });
});

afterEach(() => {
  desmontar();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  if (ZONA_ORIGINAL === undefined) delete process.env.TZ;
  else process.env.TZ = ZONA_ORIGINAL;
});

describe("L3 · ventana 'en vivo' (America/Guayaquil)", () => {
  it("'en vivo' cambia exactamente en el borde de 1 h antes del inicio", () => {
    expect(ventanaEvento(FECHA, () => new Date("2027-03-01T17:59:59.999-05:00")).enVivo).toBe(false);
    expect(ventanaEvento(FECHA, () => new Date("2027-03-01T18:00:00.000-05:00")).enVivo).toBe(true);
    expect(ventanaEvento(FECHA, () => new Date(ecuador(FECHA) - UNA_HORA)).enVivo).toBe(true);
    expect(ventanaEvento(FECHA, () => new Date(ecuador(FECHA) - UNA_HORA - 1)).enVivo).toBe(false);
  });

  it("'en vivo' sigue activo después del inicio (no hay fin definido)", () => {
    expect(ventanaEvento(FECHA, () => new Date("2027-03-01T19:00:00-05:00")).enVivo).toBe(true);
    expect(ventanaEvento(FECHA, () => new Date("2027-03-01T20:30:00-05:00")).enVivo).toBe(true);
  });

  it("la consulta de estado usa el día de Guayaquil, no el UTC", () => {
    // 2027-03-02T02:00Z es 2027-03-01 21:00 en Ecuador: mismo día que el evento.
    const diaUtcSiguiente = new Date("2027-03-02T02:00:00Z");
    expect(ventanaEvento("2027-03-01T08:00:00-05:00", () => diaUtcSiguiente).consultar).toBe(true);
  });

  it("la consulta sigue activa hasta las 23:59:59.999 de Guayaquil", () => {
    expect(ventanaEvento(FECHA, () => new Date("2027-03-01T00:00:00.000-05:00")).consultar).toBe(true);
    expect(ventanaEvento(FECHA, () => new Date("2027-03-01T23:59:59.999-05:00")).consultar).toBe(true);
  });

  it("cambio de día: a las 00:00 de Guayaquil la consulta se apaga", () => {
    expect(ventanaEvento(FECHA, () => new Date("2027-03-02T00:00:00.000-05:00")).consultar).toBe(false);
    // En UTC esa misma hora cae en 05:00Z del 2 de marzo; el instante anterior sigue siendo el día 1.
    expect(ventanaEvento(FECHA, () => new Date("2027-03-02T04:59:59.999Z")).consultar).toBe(true);
  });

  it("una transmisión que empieza después de medianoche abre 'en vivo' antes del cambio de día", () => {
    const tarde = "2027-03-02T00:30:00-05:00";
    expect(ventanaEvento(tarde, () => new Date("2027-03-01T23:29:59.999-05:00")).enVivo).toBe(false);
    const borde = ventanaEvento(tarde, () => new Date("2027-03-01T23:30:00.000-05:00"));
    expect(borde.enVivo).toBe(true);
    expect(borde.consultar).toBe(false);
  });

  it.each(["UTC", "Asia/Tokyo", "America/Los_Angeles"])("el resultado no depende de la zona del servidor (TZ=%s)", (zona) => {
    process.env.TZ = zona;
    expect(ventanaEvento(FECHA, () => new Date("2027-03-01T17:59:59.999-05:00")).enVivo).toBe(false);
    expect(ventanaEvento(FECHA, () => new Date("2027-03-01T18:00:00.000-05:00")).enVivo).toBe(true);
    expect(ventanaEvento(FECHA, () => new Date("2027-03-02T00:00:00.000-05:00")).consultar).toBe(false);
  });
});

describe("L3 · VideoEvento con reloj simulado", () => {
  const vista = { slug: CARTA, fecha: FECHA, lang: "es" as const, t, live: EN_VIVO };

  it("antes de la ventana muestra la fecha de inicio en Guayaquil y no el directo", () => {
    vi.useFakeTimers({ now: new Date("2027-03-01T17:59:59.999-05:00") });
    montar(() => <VideoEvento {...vista} video={undefined} />);
    vi.advanceTimersByTime(0);
    expect(textoDe()).toContain(t.starts);
    expect(textoDe()).toContain("19:00");
    expect(textoDe()).not.toContain(t.play);
  });

  it("en el borde exacto (18:00) pasa a en vivo sin esperar al intervalo", () => {
    vi.useFakeTimers({ now: new Date("2027-03-01T18:00:00.000-05:00") });
    montar(() => <VideoEvento {...vista} video={undefined} />);
    vi.advanceTimersByTime(0);
    expect(textoDe()).toContain(t.play);
    expect(textoDe()).not.toContain(t.starts);
  });

  it("sin recargar, el cambio a en vivo llega en el siguiente tick de 30 s", () => {
    vi.useFakeTimers({ now: new Date("2027-03-01T17:59:45.000-05:00") });
    montar(() => <VideoEvento {...vista} video={undefined} />);
    vi.advanceTimersByTime(0);
    expect(textoDe()).toContain(t.starts);

    vi.advanceTimersByTime(29_999); // 18:00:14.999: aún no hay tick
    expect(textoDe()).toContain(t.starts);

    vi.advanceTimersByTime(1); // 18:00:15: tick del intervalo de 30 s
    expect(textoDe()).toContain(t.play);
  });
});

describe("L3 · EstadoEvento consulta solo durante el día del evento", () => {
  const fetchFalso = vi.fn<(url: string) => Promise<Response>>(async () => new Response(JSON.stringify({ revealed: false }), { status: 200 }));

  beforeEach(() => {
    fetchFalso.mockClear();
    vi.stubGlobal("fetch", fetchFalso);
  });

  const montarEstado = () =>
    montar(() => <EstadoEvento slug={CARTA} fecha={FECHA} inicial={{ revealed: false }} t={t} />);

  it("el día del evento consulta /estado al montar y cada 10 s", async () => {
    vi.useFakeTimers({ now: new Date("2027-03-01T20:00:00-05:00") });
    montarEstado();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    expect(String(fetchFalso.mock.calls[0]?.[0])).toBe(`/api/eventos/${CARTA}/estado`);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });

  it("después de medianoche (Guayaquil) sigue consultando /estado mientras no haya revelación", async () => {
    vi.useFakeTimers({ now: new Date("2027-03-02T00:10:00-05:00") });
    montarEstado();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });

  it("el sondeo sigue activo hasta exactamente inicio + 24 h (límite de 2027-03-02 19:00)", async () => {
    // Montado a 18:59:40 del día siguiente: tick a 18:59:50 (dentro) y tick a 19:00:00 (justo en el límite).
    vi.useFakeTimers({ now: new Date("2027-03-02T18:59:40-05:00") });
    montarEstado();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchFalso).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });

  it("después de inicio + 24 h no vuelve a consultar aunque no haya revelación", async () => {
    vi.useFakeTimers({ now: new Date("2027-03-02T19:00:00-05:00") });
    montarEstado();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchFalso).not.toHaveBeenCalled();
  });
});

describe("L3 · consultarEstadoEvento (sondeo de /estado)", () => {
  it("no consulta antes del día del evento en Guayaquil", () => {
    expect(consultarEstadoEvento(FECHA, () => new Date("2027-02-28T23:59:59.999-05:00"))).toBe(false);
    expect(consultarEstadoEvento(FECHA, () => new Date("2027-03-01T00:00:00.000-05:00"))).toBe(true);
  });

  it("consulta en el día del evento y en las 24 h siguientes al inicio", () => {
    expect(consultarEstadoEvento(FECHA, () => new Date("2027-03-01T12:00:00-05:00"))).toBe(true);
    expect(consultarEstadoEvento(FECHA, () => new Date("2027-03-02T00:10:00-05:00"))).toBe(true);
    expect(consultarEstadoEvento(FECHA, () => new Date("2027-03-02T18:59:59.999-05:00"))).toBe(true);
  });

  it("el límite es inicio + 24 h: en 2027-03-02 19:00:00.000 deja de consultar", () => {
    expect(consultarEstadoEvento(FECHA, () => new Date("2027-03-02T19:00:00.000-05:00"))).toBe(false);
    expect(consultarEstadoEvento(FECHA, () => new Date("2027-03-02T19:00:00.001-05:00"))).toBe(false);
  });

  it("el inicio cuenta en milisegundos, no en días: una transmisión tardía sigue cubierta", () => {
    // Evento a las 23:30 de Guayaquil: el límite cae a las 23:30 del día siguiente.
    const tarde = "2027-03-01T23:30:00-05:00";
    expect(consultarEstadoEvento(tarde, () => new Date("2027-03-02T23:29:59.999-05:00"))).toBe(true);
    expect(consultarEstadoEvento(tarde, () => new Date("2027-03-02T23:30:00.000-05:00"))).toBe(false);
  });

  it("el límite no depende de la zona del servidor", () => {
    for (const zona of ["UTC", "Asia/Tokyo", "America/Los_Angeles"]) {
      process.env.TZ = zona;
      expect(consultarEstadoEvento(FECHA, () => new Date("2027-03-02T18:59:59.999-05:00"))).toBe(true);
      expect(consultarEstadoEvento(FECHA, () => new Date("2027-03-02T19:00:00.000-05:00"))).toBe(false);
    }
  });
});
