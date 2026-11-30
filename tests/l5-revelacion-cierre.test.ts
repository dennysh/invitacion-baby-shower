import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Repositorio } from "@/lib/datos/tipos";
import { ErrorDatos } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { manejarEstado, manejarRevelacion } from "@/lib/datos/revelacion";
import { manejarEncuesta } from "@/lib/datos/http-social";
import { hashDispositivo } from "@/lib/datos/seguridad";
import { CARTA, reloj, solicitud } from "./soporte-regalos";
import { TOKEN_CARTA, configurarTokens, dispositivo, leerCrudo, peticionRevelar } from "./soporte-revelacion";

vi.mock("server-only", () => ({}));

const soporte = vi.hoisted(() => ({ repo: undefined as Repositorio | undefined }));
vi.mock("@/lib/datos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/datos")>()),
  obtenerRepositorio: () => {
    if (!soporte.repo) throw new Error("Repositorio de prueba no preparado");
    return soporte.repo;
  },
}));

const DIA = 86_400_000;
const RAIZ = fileURLToPath(new URL("..", import.meta.url));

let repo: Repositorio;
let tiempo: ReturnType<typeof reloj>;
let restaurar: () => void;

beforeEach(() => {
  tiempo = reloj("2027-03-01T12:00:00.000Z");
  repo = crearRepositorioMemoria({ ahora: tiempo.ahora });
  soporte.repo = repo;
  restaurar = configurarTokens({ [CARTA]: TOKEN_CARTA });
});

afterEach(() => {
  restaurar();
});

const votar = (n: number, guess: "nino" | "nina") =>
  manejarEncuesta(solicitud({ guess, deviceId: dispositivo(n) }), CARTA).then(leerCrudo);
const guardar = (gender: "boy" | "girl") =>
  manejarRevelacion(peticionRevelar({ accion: "guardar", gender }, TOKEN_CARTA), CARTA).then(leerCrudo);
const revelar = () =>
  manejarRevelacion(peticionRevelar({ accion: "revelar" }, TOKEN_CARTA), CARTA).then(leerCrudo);
const estado = () => manejarEstado(CARTA).then(leerCrudo);

describe("L5 · antes de revelar la encuesta sigue abierta", () => {
  it("cambiar el voto actualiza los porcentajes (control)", async () => {
    expect((await votar(1, "nino")).cuerpo).toEqual({ nino: 100, nina: 0, total: 1 });
    expect((await votar(2, "nina")).cuerpo).toEqual({ nino: 50, nina: 50, total: 2 });
    expect((await votar(1, "nina")).cuerpo).toEqual({ nino: 0, nina: 100, total: 2 });
  });
});

describe("L5 · tras revelar, la encuesta queda cerrada", () => {
  beforeEach(async () => {
    for (const n of [1, 2, 3]) await votar(n, "nino");
    await votar(4, "nina");
    expect((await guardar("girl")).status).toBe(200);
    expect((await revelar()).status).toBe(200);
  });

  it("el resultado revelado coincide con los votos del momento de revelar", async () => {
    const r = await estado();
    expect(r.cuerpo).toEqual({ revealed: true, gender: "girl", resultado: { nino: 75, nina: 25, total: 4 } });
  });

  it("un voto de un dispositivo nuevo responde 409 y no cambia el resultado", async () => {
    const antes = (await estado()).texto;
    const r = await votar(5, "nina");
    expect(r).toMatchObject({ status: 409, cuerpo: { error: "poll_closed" } });
    expect((await estado()).texto).toBe(antes);
  });

  it("cambiar el voto de un dispositivo ya registrado también se rechaza", async () => {
    const antes = (await estado()).texto;
    const r = await votar(1, "nina");
    expect(r).toMatchObject({ status: 409, cuerpo: { error: "poll_closed" } });
    expect((await estado()).texto).toBe(antes);
  });

  it("los porcentajes siguen congelados aunque pase el tiempo", async () => {
    const antes = (await estado()).texto;
    tiempo.avanzar(3 * DIA);
    expect((await votar(6, "nino")).status).toBe(409);
    expect((await estado()).texto).toBe(antes);
  });

  it("el repositorio rechaza votar aunque se llame directamente", async () => {
    await expect(repo.votar(CARTA, hashDispositivo(dispositivo(9), "sal-sintetica"), "nina")).rejects.toBeInstanceOf(ErrorDatos);
  });

  it("no se puede cambiar el género ni revelar de nuevo", async () => {
    expect(await guardar("boy")).toMatchObject({ status: 409, cuerpo: { error: "not_available" } });
    expect(await revelar()).toMatchObject({ status: 409, cuerpo: { error: "not_available" } });
    expect((await estado()).cuerpo).toMatchObject({ revealed: true, gender: "girl" });
  });
});

describe("L5 · casos límite del cierre", () => {
  it("revelar sin ningún voto muestra 0 % y total 0", async () => {
    await guardar("girl");
    expect((await revelar()).status).toBe(200);
    expect((await estado()).cuerpo).toEqual({ revealed: true, gender: "girl", resultado: { nino: 0, nina: 0, total: 0 } });
  });

  it("la base de datos también rechaza votos tras revelar (migración 0003)", () => {
    const sql = readFileSync(path.join(RAIZ, "supabase/migrations/0003_revelacion.sql"), "utf8");
    const funcion = sql.slice(sql.indexOf("function public.votar_encuesta"));
    expect(funcion).toContain("revealed_at is not null");
    expect(funcion).toContain("Encuesta cerrada");
  });
});
