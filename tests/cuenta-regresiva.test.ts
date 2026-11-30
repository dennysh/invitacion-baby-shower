import { describe, expect, it } from "vitest";
import { calcularCuentaRegresiva } from "@/lib/cuenta-regresiva";

// Ecuador (America/Guayaquil) es UTC-05:00 sin horario de verano.
const FECHA = "2027-06-20T14:00:00-05:00"; // equivale a 2027-06-20T19:00:00Z

describe("calcularCuentaRegresiva (L3)", () => {
  it("desglosa días, horas, minutos y segundos con un reloj simulado", () => {
    // 2027-06-17 10:20:30 (Guayaquil) -> 2027-06-20 14:00:00: 3 d, 3 h, 39 min, 30 s
    const ahora = Date.parse("2027-06-17T10:20:30-05:00");
    expect(calcularCuentaRegresiva(FECHA, ahora)).toEqual({ dias: 3, horas: 3, minutos: 39, segundos: 30, terminada: false });
  });

  it("el resultado es el mismo al expresar la fecha en UTC (zona Guayaquil)", () => {
    const ahora = Date.parse("2027-06-19T14:00:00-05:00");
    const enUtc = "2027-06-20T19:00:00Z";
    expect(calcularCuentaRegresiva(enUtc, ahora)).toEqual(calcularCuentaRegresiva(FECHA, ahora));
    expect(calcularCuentaRegresiva(FECHA, ahora)).toEqual({ dias: 1, horas: 0, minutos: 0, segundos: 0, terminada: false });
  });

  it("a un segundo de la fecha muestra 1 segundo restante", () => {
    const ahora = Date.parse("2027-06-20T13:59:59-05:00");
    expect(calcularCuentaRegresiva(FECHA, ahora)).toEqual({ dias: 0, horas: 0, minutos: 0, segundos: 1, terminada: false });
  });

  it("al llegar exactamente a cero queda terminada", () => {
    const ahora = Date.parse(FECHA);
    expect(calcularCuentaRegresiva(FECHA, ahora)).toEqual({ dias: 0, horas: 0, minutos: 0, segundos: 0, terminada: true });
  });

  it("después de la fecha no aparece tiempo negativo y queda terminada", () => {
    const ahora = Date.parse("2027-06-21T10:00:00-05:00");
    expect(calcularCuentaRegresiva(FECHA, ahora)).toEqual({ dias: 0, horas: 0, minutos: 0, segundos: 0, terminada: true });
  });
});
