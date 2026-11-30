import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Repositorio } from "@/lib/datos/tipos";
import { ErrorDatos } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { crearRepositorioSupabase } from "@/lib/datos/supabase";
import { manejarEstado, manejarRevelacion } from "@/lib/datos/revelacion";
import { manejarEncuesta } from "@/lib/datos/http-social";
import { CARTA, reloj, solicitud } from "./soporte-regalos";
import { TOKEN_CARTA, configurarTokens, dispositivo, leerCrudo, peticionRevelar } from "./soporte-revelacion";

vi.mock("server-only", () => ({}));

// Cliente de Supabase falso: cada prueba fija la respuesta de rpc() y de from(). No hay red.
type Respuesta = { data: unknown; error: { code?: string; message: string } | null };
const falso = vi.hoisted(() => ({
  rpc: (() => Promise.resolve({ data: null, error: null })) as (nombre: string, args: unknown) => Promise<Respuesta>,
  tablas: [] as string[],
  from: (() => undefined) as (tabla: string) => unknown,
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    rpc: (nombre: string, args: unknown) => falso.rpc(nombre, args),
    from: (tabla: string) => {
      falso.tablas.push(tabla);
      return falso.from(tabla);
    },
  }),
}));

// Encadenado tipo PostgREST: select/eq/not devuelven la misma cadena; maybeSingle resuelve la respuesta.
function consulta(respuesta: Respuesta): unknown {
  const cadena: Record<string, unknown> = {};
  for (const metodo of ["select", "eq", "not", "in", "order"]) cadena[metodo] = () => cadena;
  cadena.maybeSingle = () => Promise.resolve(respuesta);
  return cadena;
}

const soporte = vi.hoisted(() => ({ repo: undefined as Repositorio | undefined }));
vi.mock("@/lib/datos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/datos")>()),
  obtenerRepositorio: () => {
    if (!soporte.repo) throw new Error("Repositorio de prueba no preparado");
    return soporte.repo;
  },
}));

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const SQL = readFileSync(path.join(RAIZ, "supabase/migrations/0003_revelacion.sql"), "utf8");

const ERROR_CONEXION = { code: "08006", message: "connection failure" };
const CERRADO = { code: "P0001", message: "No disponible" };

const guardar = () =>
  manejarRevelacion(peticionRevelar({ accion: "guardar", gender: "girl" }, TOKEN_CARTA), CARTA).then(leerCrudo);
const revelar = () =>
  manejarRevelacion(peticionRevelar({ accion: "revelar" }, TOKEN_CARTA), CARTA).then(leerCrudo);
const estado = () => manejarEstado(CARTA).then(leerCrudo);
const votar = () =>
  manejarEncuesta(solicitud({ guess: "nina", deviceId: dispositivo(1) }), CARTA).then(leerCrudo);

let restaurar: () => void;

beforeEach(() => {
  falso.rpc = () => Promise.resolve({ data: null, error: null });
  falso.from = () => consulta({ data: null, error: null });
  falso.tablas = [];
  soporte.repo = crearRepositorioSupabase("https://proyecto-sintetico.invalid", "clave-sintetica");
  restaurar = configurarTokens({ [CARTA]: TOKEN_CARTA });
});

afterEach(() => {
  restaurar();
});

describe("L5 · errores de infraestructura responden 503, no 409 (Supabase)", () => {
  it("guardar_genero con un error de conexión responde 503 y no 409", async () => {
    falso.rpc = () => Promise.resolve({ data: null, error: ERROR_CONEXION });
    expect(await guardar()).toMatchObject({ status: 503, cuerpo: { error: "unavailable" } });
  });

  it("revelar_evento con un error de conexión responde 503 y no 409", async () => {
    falso.rpc = () => Promise.resolve({ data: null, error: ERROR_CONEXION });
    expect(await revelar()).toMatchObject({ status: 503, cuerpo: { error: "unavailable" } });
  });

  it("un P0001 con otro mensaje no es 'ya revelado': responde 503", async () => {
    falso.rpc = () => Promise.resolve({ data: null, error: { code: "P0001", message: "otro fallo" } });
    expect(await guardar()).toMatchObject({ status: 503 });
    expect(await revelar()).toMatchObject({ status: 503 });
  });

  it("solo el P0001 'No disponible' de la base responde 409 (evento ya revelado)", async () => {
    falso.rpc = () => Promise.resolve({ data: null, error: CERRADO });
    expect(await guardar()).toMatchObject({ status: 409, cuerpo: { error: "not_available" } });
    expect(await revelar()).toMatchObject({ status: 409, cuerpo: { error: "not_available" } });
  });

  it("leer reveals con error responde 503 en /estado", async () => {
    falso.from = () => consulta({ data: null, error: ERROR_CONEXION });
    const r = await estado();
    expect(r).toMatchObject({ status: 503, cuerpo: { error: "unavailable" } });
    expect(r.texto.includes("revealed")).toBe(false);
  });

  it("si el recuento falla al consultar /estado revelado, responde 503 y no inventa porcentajes", async () => {
    falso.from = () => consulta({ data: { gender: "girl" }, error: null });
    falso.rpc = () => Promise.resolve({ data: null, error: ERROR_CONEXION });
    const r = await estado();
    expect(r).toMatchObject({ status: 503, cuerpo: { error: "unavailable" } });
    expect(r.texto.includes("resultado")).toBe(false);
  });

  it("un error no esperado en el repositorio en memoria también responde 503", async () => {
    soporte.repo = {
      ...crearRepositorioMemoria({ ahora: reloj().ahora }),
      guardarGenero: () => Promise.reject(new Error("fallo interno")),
    };
    expect(await guardar()).toMatchObject({ status: 503 });
  });

  it("ErrorDatos del repositorio en memoria sigue siendo 409", async () => {
    soporte.repo = {
      ...crearRepositorioMemoria({ ahora: reloj().ahora }),
      revelar: () => Promise.reject(new ErrorDatos("No disponible")),
    };
    expect(await revelar()).toMatchObject({ status: 409 });
  });
});

describe("L5 · votar: solo 'Encuesta cerrada' y 'No disponible' (P0001) son 409 poll_closed", () => {
  const VOTO_CERRADO = { code: "P0001", message: "Encuesta cerrada" };
  const NO_DISPONIBLE = { code: "P0001", message: "No disponible" };

  it("P0001 'Encuesta cerrada' lanza ErrorDatos en el repositorio y responde 409 poll_closed", async () => {
    falso.rpc = (nombre) => {
      expect(nombre).toBe("votar_encuesta");
      return Promise.resolve({ data: null, error: VOTO_CERRADO });
    };
    await expect(soporte.repo!.votar(CARTA, "hash-sintetico", "nina")).rejects.toBeInstanceOf(ErrorDatos);
    expect(await votar()).toMatchObject({ status: 409, cuerpo: { error: "poll_closed" } });
  });

  it("P0001 'No disponible' lanza ErrorDatos en el repositorio y responde 409 poll_closed", async () => {
    falso.rpc = () => Promise.resolve({ data: null, error: NO_DISPONIBLE });
    await expect(soporte.repo!.votar(CARTA, "hash-sintetico", "nina")).rejects.toBeInstanceOf(ErrorDatos);
    expect(await votar()).toMatchObject({ status: 409, cuerpo: { error: "poll_closed" } });
  });

  it("P0001 con otro texto lanza error genérico (no ErrorDatos) y responde 500 sin detalles", async () => {
    falso.rpc = () =>
      Promise.resolve({ data: null, error: { code: "P0001", message: "fallo interno del voto xyz" } });
    const error = await soporte.repo!.votar(CARTA, "hash-sintetico", "nina").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(ErrorDatos);

    const r = await votar();
    expect(r).toMatchObject({ status: 500 });
    expect(r.cuerpo).toEqual({ error: "server_error" });
    expect(r.texto).not.toContain("fallo interno");
  });

  it("otro código con texto de cierre lanza error genérico y responde 500 sin detalles", async () => {
    falso.rpc = () =>
      Promise.resolve({ data: null, error: { code: "23505", message: "Encuesta cerrada" } });
    const error = await soporte.repo!.votar(CARTA, "hash-sintetico", "nina").catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(ErrorDatos);

    const r = await votar();
    expect(r).toMatchObject({ status: 500, cuerpo: { error: "server_error" } });
    expect(r.texto).not.toContain("Encuesta cerrada");
  });

  it("un error de conexión al votar responde 500 sin detalles (no 409)", async () => {
    falso.rpc = () => Promise.resolve({ data: null, error: ERROR_CONEXION });
    const r = await votar();
    expect(r).toMatchObject({ status: 500, cuerpo: { error: "server_error" } });
    expect(r.texto).not.toContain("connection failure");
  });
});

describe("L5 · el recuento de votos sale de la RPC contar_votos (migración 0003)", () => {
  it("/estado revelado llama a contar_votos con el slug y no lee la tabla de votos", async () => {
    falso.from = (tabla) =>
      consulta(tabla === "reveals" ? { data: { gender: "boy" }, error: null } : { data: [], error: null });
    const llamadas: Array<{ nombre: string; args: unknown }> = [];
    falso.rpc = (nombre, args) => {
      llamadas.push({ nombre, args });
      return Promise.resolve({ data: [{ nino: 3, nina: 1 }], error: null });
    };

    const r = await estado();
    expect(r.cuerpo).toEqual({
      revealed: true,
      gender: "boy",
      resultado: { nino: 75, nina: 25, total: 4 },
    });
    expect(llamadas).toEqual([{ nombre: "contar_votos", args: { p_event_slug: CARTA } }]);
    expect(falso.tablas).not.toContain("votes");
  });

  it("el recuento convierte los bigint que llegan como texto de PostgREST", async () => {
    falso.from = () => consulta({ data: { gender: "girl" }, error: null });
    falso.rpc = () => Promise.resolve({ data: [{ nino: "0", nina: "2" }], error: null });
    expect((await estado()).cuerpo).toMatchObject({ resultado: { nino: 0, nina: 100, total: 2 } });
  });

  it("sin reveals revelado no se llama a la RPC", async () => {
    let llamadas = 0;
    falso.from = () => consulta({ data: null, error: null });
    falso.rpc = () => {
      llamadas += 1;
      return Promise.resolve({ data: [], error: null });
    };
    expect((await estado()).cuerpo).toEqual({ revealed: false });
    expect(llamadas).toBe(0);
  });

  it("la función está definida como SQL de solo lectura, con search_path fijo y sin acceso público", () => {
    const definicion = SQL.slice(SQL.indexOf("create function public.contar_votos"));
    expect(definicion).toMatch(/returns table\(nino bigint,nina bigint\)\s+language sql stable security definer/);
    expect(definicion).toMatch(/set search_path = pg_catalog, public/);
    expect(definicion).toMatch(/count\(\*\) filter\(where v\.guess='nino'\),count\(\*\) filter\(where v\.guess='nina'\)/);
    expect(definicion).toMatch(/where v\.event_slug=p_event_slug/);
    expect(SQL).toMatch(/revoke all on function public\.contar_votos\(text\) from public, anon, authenticated;/);
    expect(SQL).toMatch(/grant execute on function public\.contar_votos\(text\) to service_role;/);
  });

  it("solo service_role recibe EXECUTE: no hay ningún otro grant sobre contar_votos", () => {
    const concesiones = [...SQL.matchAll(/grant execute on function public\.contar_votos[^;]*;/g)].map((m) => m[0]);
    expect(concesiones).toEqual(["grant execute on function public.contar_votos(text) to service_role;"]);
  });
});
