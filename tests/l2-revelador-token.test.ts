import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Repositorio } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { autorizarRevelador, manejarEstado, manejarRevelacion, nombreHashRevelador } from "@/lib/datos/revelacion";
import { hashToken } from "@/lib/datos/seguridad";
import { CAJITA, CARTA } from "./soporte-regalos";
import { TOKEN_AJENO, TOKEN_CAJITA, TOKEN_CARTA, configurarTokens, leerCrudo, peticionRevelar } from "./soporte-revelacion";

vi.mock("server-only", () => ({}));
// Espía sobre la comparación: envuelve la implementación real, así la prueba de tiempo constante ejecuta código real.
vi.mock("node:crypto", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:crypto")>();
  return { ...original, timingSafeEqual: vi.fn(original.timingSafeEqual) };
});

const soporte = vi.hoisted(() => ({ repo: undefined as Repositorio | undefined }));
vi.mock("@/lib/datos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/datos")>()),
  obtenerRepositorio: () => {
    if (!soporte.repo) throw new Error("Repositorio de prueba no preparado");
    return soporte.repo;
  },
}));

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const GENERO = "girl";

let repo: Repositorio;
let restaurar: () => void;

beforeEach(() => {
  repo = crearRepositorioMemoria({ ahora: () => new Date("2027-03-01T12:00:00.000Z") });
  soporte.repo = repo;
  restaurar = configurarTokens({ [CARTA]: TOKEN_CARTA, [CAJITA]: TOKEN_CAJITA });
});

afterEach(() => {
  restaurar();
});

const guardar = (token: string | undefined, slug = CARTA) =>
  manejarRevelacion(peticionRevelar({ accion: "guardar", gender: GENERO }, token), slug).then(leerCrudo);
const revelar = (token: string | undefined, slug = CARTA) =>
  manejarRevelacion(peticionRevelar({ accion: "revelar" }, token), slug).then(leerCrudo);

describe("L2 · un token correcto guarda y revela", () => {
  it("guarda el género, sigue sin revelarlo y después revela", async () => {
    const guardado = await guardar(TOKEN_CARTA);
    expect(guardado).toMatchObject({ status: 200, cuerpo: { saved: true } });
    expect(await repo.estadoRevelacion(CARTA)).toEqual({ revealed: false });

    const revelado = await revelar(TOKEN_CARTA);
    expect(revelado.status).toBe(200);

    const estado = await leerCrudo(await manejarEstado(CARTA));
    expect(estado.cuerpo).toMatchObject({ revealed: true, gender: GENERO });
  });

  it("revelar sin género guardado responde 409 y no revela nada", async () => {
    const r = await revelar(TOKEN_CARTA);
    expect(r).toMatchObject({ status: 409, cuerpo: { error: "not_available" } });
    expect(await repo.estadoRevelacion(CARTA)).toEqual({ revealed: false });
  });
});

describe("L2 · credenciales incorrectas no guardan ni revelan", () => {
  it.each([
    ["sin cabecera", undefined],
    ["cabecera vacía", ""],
    ["token distinto con la longitud correcta", TOKEN_AJENO],
    ["el mismo token en mayúsculas", TOKEN_CARTA.toUpperCase()],
    ["token más corto que el mínimo", TOKEN_CARTA.slice(0, 63)],
    ["token más largo que el máximo", TOKEN_CARTA + "0".repeat(193)],
    ["token de otro evento", TOKEN_CAJITA],
  ])("%s → 403 en guardar y en revelar", async (_descripcion, token) => {
    expect(await guardar(token)).toMatchObject({ status: 403, cuerpo: { error: "forbidden" } });
    expect(await revelar(token)).toMatchObject({ status: 403, cuerpo: { error: "forbidden" } });
    expect(await repo.estadoRevelacion(CARTA)).toEqual({ revealed: false });
  });

  it("un intento fallido no deja huella: el token correcto luego sigue sin género guardado", async () => {
    await guardar(TOKEN_AJENO);
    expect(await revelar(TOKEN_CARTA)).toMatchObject({ status: 409 });
  });
});

describe("L2 · cada evento tiene su propio token", () => {
  it("el token de la cajita no sirve para la carta y viceversa", async () => {
    expect((await guardar(TOKEN_CAJITA, CARTA)).status).toBe(403);
    expect((await guardar(TOKEN_CARTA, CAJITA)).status).toBe(403);
  });

  it("el token correcto de cada evento sí guarda en ese evento", async () => {
    expect((await guardar(TOKEN_CAJITA, CAJITA)).status).toBe(200);
    expect(await repo.estadoRevelacion(CAJITA)).toEqual({ revealed: false });
    expect((await revelar(TOKEN_CAJITA, CAJITA)).status).toBe(200);
    expect(await repo.estadoRevelacion(CARTA)).toEqual({ revealed: false });
  });

  it("un evento sin hash configurado no se puede revelar con ningún token", async () => {
    delete process.env[nombreHashRevelador(CAJITA)];
    expect((await guardar(TOKEN_CAJITA, CAJITA)).status).toBe(403);
    expect((await guardar(TOKEN_CARTA, CAJITA)).status).toBe(403);
  });

  it("un hash configurado con formato inválido no autoriza a nadie", async () => {
    process.env[nombreHashRevelador(CARTA)] = "no-es-un-hash";
    expect((await guardar(TOKEN_CARTA)).status).toBe(403);
  });
});

describe("L2 · autorizarRevelador", () => {
  it("acepta solo el token cuyo hash coincide", () => {
    const hash = hashToken(TOKEN_CARTA);
    expect(autorizarRevelador(CARTA, TOKEN_CARTA, hash)).toBe(true);
    expect(autorizarRevelador(CARTA, TOKEN_AJENO, hash)).toBe(false);
    expect(autorizarRevelador(CARTA, "", hash)).toBe(false);
  });

  it("sin hash configurado en el entorno no autoriza ningún token", () => {
    delete process.env[nombreHashRevelador(CARTA)];
    expect(autorizarRevelador(CARTA, TOKEN_CARTA)).toBe(false);
  });
});

describe("L2 · solo se guarda el hash", () => {
  it("el script imprime un hash que corresponde al token del enlace, y el hash no contiene el token", () => {
    const salida = execFileSync(
      process.execPath,
      [path.join(RAIZ, "node_modules/tsx/dist/cli.mjs"), path.join(RAIZ, "scripts/revelador-token.ts"), CARTA],
      { cwd: RAIZ, encoding: "utf8" },
    );
    const [lineaVariable, lineaEnlace] = salida.trim().split("\n");
    const variable = /^(REVEAL_TOKEN_HASH_[A-Z_]+)=([a-f0-9]{64})$/.exec(lineaVariable ?? "");
    const token = /#([a-f0-9]{64})$/.exec(lineaEnlace ?? "")?.[1] ?? "";

    expect(variable?.[1]).toBe(nombreHashRevelador(CARTA));
    expect(token.length).toBe(64);
    expect(hashToken(token) === variable?.[2]).toBe(true);
    expect(lineaVariable?.includes(token)).toBe(false);
    // El par generado por el script funciona con el servidor, sin imprimir el token.
    expect(autorizarRevelador(CARTA, token, variable?.[2])).toBe(true);
  }, 60_000);

  it("la tabla de revelación no tiene columna para token ni hash", () => {
    const sql = readFileSync(path.join(RAIZ, "supabase/migrations/0003_revelacion.sql"), "utf8");
    const tabla = sql.slice(sql.indexOf("create table public.reveals"), sql.indexOf(");"));
    expect(tabla.length).toBeGreaterThan(0);
    expect(/token|hash/i.test(tabla)).toBe(false);
  });

  it("las respuestas de guardar, revelar y estado nunca contienen el token ni su hash", async () => {
    const hash = hashToken(TOKEN_CARTA);
    const respuestas = [
      await guardar(TOKEN_CARTA),
      await revelar(TOKEN_CARTA),
      await leerCrudo(await manejarEstado(CARTA)),
      await revelar(TOKEN_AJENO),
    ];
    for (const r of respuestas) {
      expect(r.texto.includes(TOKEN_CARTA)).toBe(false);
      expect(r.texto.includes(hash)).toBe(false);
    }
  });
});

describe("L2 · comparación en tiempo constante", () => {
  it.each([
    ["token correcto", TOKEN_CARTA],
    ["token ajeno", TOKEN_AJENO],
    ["token vacío", ""],
    ["token demasiado largo", "x".repeat(300)],
  ])("siempre compara con timingSafeEqual con 32 bytes por lado (%s)", (_descripcion, token) => {
    const espia = vi.mocked(timingSafeEqual);
    espia.mockClear();
    autorizarRevelador(CARTA, token, hashToken(TOKEN_CARTA));

    expect(espia).toHaveBeenCalledTimes(1);
    const [a, b] = espia.mock.calls[0] ?? [];
    expect(Buffer.byteLength(a as Buffer)).toBe(32);
    expect(Buffer.byteLength(b as Buffer)).toBe(32);
  });

  it("con un hash configurado mal formado también compara (no hay atajo de salida temprana)", () => {
    const espia = vi.mocked(timingSafeEqual);
    espia.mockClear();
    expect(autorizarRevelador(CARTA, TOKEN_CARTA, "no-es-un-hash")).toBe(false);
    expect(espia).toHaveBeenCalledTimes(1);
  });
});
