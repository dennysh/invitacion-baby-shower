import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Repositorio } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { calcularPorcentajes } from "@/lib/datos/muro-encuesta";
import { hashDispositivo } from "@/lib/datos/seguridad";
import { manejarEncuesta } from "@/lib/datos/http-social";
import { CAJITA, CARTA, solicitud, leer } from "./soporte-regalos";

vi.mock("server-only", () => ({}));

const soporte = vi.hoisted(() => ({ repo: undefined as Repositorio | undefined }));
vi.mock("@/lib/datos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/datos")>()),
  obtenerRepositorio: () => {
    if (!soporte.repo) throw new Error("Repositorio de prueba no preparado");
    return soporte.repo;
  },
}));

const SAL = "sal-de-prueba";
const DISPOSITIVO_A = "dispositivo-a-0001";
const DISPOSITIVO_B = "dispositivo-b-0002";
const DISPOSITIVO_C = "dispositivo-c-0003";

describe("L3 · hashDispositivo", () => {
  it("devuelve un SHA-256 en hexadecimal y no contiene el identificador en claro", () => {
    const hash = hashDispositivo(DISPOSITIVO_A, SAL);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain(DISPOSITIVO_A);
    expect(hash).not.toBe(DISPOSITIVO_A);
  });

  it("es determinista para el mismo dispositivo y distinto para dispositivos distintos", () => {
    expect(hashDispositivo(DISPOSITIVO_A, SAL)).toBe(hashDispositivo(DISPOSITIVO_A, SAL));
    expect(hashDispositivo(DISPOSITIVO_A, SAL)).not.toBe(hashDispositivo(DISPOSITIVO_B, SAL));
  });

  it("cambia con la sal", () => {
    expect(hashDispositivo(DISPOSITIVO_A, SAL)).not.toBe(hashDispositivo(DISPOSITIVO_A, "otra-sal"));
  });
});

describe("L3 · calcularPorcentajes", () => {
  it("sin votos: 0 % y 0 % con total 0", () => {
    expect(calcularPorcentajes(0, 0)).toEqual({ nino: 0, nina: 0, total: 0 });
  });

  it("un solo voto da 100 % a su opción", () => {
    expect(calcularPorcentajes(1, 0)).toEqual({ nino: 100, nina: 0, total: 1 });
    expect(calcularPorcentajes(0, 1)).toEqual({ nino: 0, nina: 100, total: 1 });
  });

  it("redondea y los dos porcentajes suman 100", () => {
    expect(calcularPorcentajes(1, 2)).toEqual({ nino: 33, nina: 67, total: 3 });
    expect(calcularPorcentajes(1, 1)).toEqual({ nino: 50, nina: 50, total: 2 });
    for (let nino = 0; nino <= 20; nino++) {
      for (let nina = 0; nina <= 20; nina++) {
        const r = calcularPorcentajes(nino, nina);
        expect(r.total).toBe(nino + nina);
        if (r.total > 0) expect(r.nino + r.nina).toBe(100);
      }
    }
  });
});

describe("L3 · votos en memoria: uno por dispositivo", () => {
  let repo: Repositorio;

  beforeEach(() => {
    repo = crearRepositorioMemoria();
  });

  it("un dispositivo que vota cuenta una vez", async () => {
    await repo.votar(CARTA, hashDispositivo(DISPOSITIVO_A, SAL), "nino");
    const resultado = await repo.votar(CARTA, hashDispositivo(DISPOSITIVO_A, SAL), "nino");
    expect(resultado).toEqual({ nino: 100, nina: 0, total: 1 });
  });

  it("cambiar el voto actualiza la opción y no suma", async () => {
    await repo.votar(CARTA, hashDispositivo(DISPOSITIVO_A, SAL), "nino");
    const resultado = await repo.votar(CARTA, hashDispositivo(DISPOSITIVO_A, SAL), "nina");
    expect(resultado).toEqual({ nino: 0, nina: 100, total: 1 });
  });

  it("tres dispositivos con dos niños y una niña: 67 % y 33 %", async () => {
    await repo.votar(CARTA, hashDispositivo(DISPOSITIVO_A, SAL), "nino");
    await repo.votar(CARTA, hashDispositivo(DISPOSITIVO_B, SAL), "nino");
    const resultado = await repo.votar(CARTA, hashDispositivo(DISPOSITIVO_C, SAL), "nina");
    expect(resultado).toEqual({ nino: 67, nina: 33, total: 3 });
  });

  it("los votos de otro evento no cuentan", async () => {
    await repo.votar(CAJITA, hashDispositivo(DISPOSITIVO_B, SAL), "nina");
    const resultado = await repo.votar(CARTA, hashDispositivo(DISPOSITIVO_A, SAL), "nino");
    expect(resultado).toEqual({ nino: 100, nina: 0, total: 1 });
  });
});

describe("L3 · POST encuesta por HTTP", () => {
  let repo: Repositorio;

  beforeEach(() => {
    vi.stubEnv("VOTE_SALT", SAL);
    repo = crearRepositorioMemoria();
    soporte.repo = repo;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const votar = async (deviceId: string, guess: string) =>
    leer(await manejarEncuesta(solicitud({ guess, deviceId }), CARTA));

  it("un voto válido responde 200 con porcentajes y total", async () => {
    const r = await votar(DISPOSITIVO_A, "nino");
    expect(r).toEqual({ status: 200, cuerpo: { nino: 100, nina: 0, total: 1 } });
  });

  it("cambiar el voto por HTTP actualiza y no suma", async () => {
    await votar(DISPOSITIVO_A, "nino");
    const r = await votar(DISPOSITIVO_A, "nina");
    expect(r.cuerpo).toEqual({ nino: 0, nina: 100, total: 1 });
  });

  it("el repositorio recibe un hash del dispositivo, no el identificador en claro", async () => {
    const espia = vi.spyOn(repo, "votar");
    await votar(DISPOSITIVO_A, "nino");

    const hashEnviado = espia.mock.calls[0]?.[1];
    expect(hashEnviado).toBeDefined();
    expect(hashEnviado).not.toBe(DISPOSITIVO_A);
    expect(hashEnviado).not.toContain(DISPOSITIVO_A);
    expect(hashEnviado).toMatch(/^[a-f0-9]{64}$/);
    expect(hashEnviado).toBe(hashDispositivo(DISPOSITIVO_A, SAL));
  });

  it("el mismo dispositivo produce siempre el mismo hash, así que el voto se reemplaza", async () => {
    const espia = vi.spyOn(repo, "votar");
    await votar(DISPOSITIVO_A, "nino");
    await votar(DISPOSITIVO_A, "nina");
    expect(espia.mock.calls[0]?.[1]).toBe(espia.mock.calls[1]?.[1]);
  });
});
