import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Repositorio } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { manejarEncuesta } from "@/lib/datos/http-social";
import { esquemaVoto } from "@/lib/datos/validacion";
import { CARTA, leer, solicitud } from "./soporte-regalos";

vi.mock("server-only", () => ({}));

const soporte = vi.hoisted(() => ({ repo: undefined as Repositorio | undefined }));
vi.mock("@/lib/datos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/datos")>()),
  obtenerRepositorio: () => {
    if (!soporte.repo) throw new Error("Repositorio de prueba no preparado");
    return soporte.repo;
  },
}));

const VALIDO = { guess: "nino", deviceId: "dispositivo-a-0001" };

describe("L4 · esquemaVoto rechaza campos extra y valores inválidos", () => {
  it("acepta el cuerpo mínimo válido", () => {
    expect(esquemaVoto.safeParse(VALIDO).success).toBe(true);
    expect(esquemaVoto.safeParse({ ...VALIDO, guess: "nina" }).success).toBe(true);
  });

  it.each(["count", "device_hash", "total", "nino", "nina", "votes", "id", "deviceHash", "event_slug"])(
    "rechaza el campo extra %s",
    (campo) => {
      expect(esquemaVoto.safeParse({ ...VALIDO, [campo]: 1 }).success).toBe(false);
    },
  );

  it.each(["niño", "NINO", "Nino", " nino", "", "si", 1, null, true])("rechaza guess inválido: %j", (guess) => {
    expect(esquemaVoto.safeParse({ ...VALIDO, guess }).success).toBe(false);
  });

  it("rechaza guess ausente", () => {
    expect(esquemaVoto.safeParse({ deviceId: VALIDO.deviceId }).success).toBe(false);
  });

  it("acepta un deviceId de 16 y de 64 caracteres; rechaza 15 y 65", () => {
    expect(esquemaVoto.safeParse({ ...VALIDO, deviceId: "a".repeat(16) }).success).toBe(true);
    expect(esquemaVoto.safeParse({ ...VALIDO, deviceId: "a".repeat(64) }).success).toBe(true);
    expect(esquemaVoto.safeParse({ ...VALIDO, deviceId: "a".repeat(15) }).success).toBe(false);
    expect(esquemaVoto.safeParse({ ...VALIDO, deviceId: "a".repeat(65) }).success).toBe(false);
  });

  it.each(["dispositivo con espacios", "dispositivo.punto.123", "<script>alert1</script>", "dispositivo/barra/123"])(
    "rechaza un deviceId con caracteres fuera de [A-Za-z0-9_-]: %s",
    (deviceId) => {
      expect(esquemaVoto.safeParse({ ...VALIDO, deviceId }).success).toBe(false);
    },
  );

  it.each([null, [], "texto", 42])("rechaza un cuerpo que no es objeto: %j", (cuerpo) => {
    expect(esquemaVoto.safeParse(cuerpo).success).toBe(false);
  });
});

describe("L4 · POST encuesta rechaza el cuerpo antes de votar", () => {
  let repo: Repositorio;

  beforeEach(() => {
    vi.stubEnv("VOTE_SALT", "sal-de-prueba");
    repo = crearRepositorioMemoria();
    soporte.repo = repo;
  });

  it("un campo extra count responde 400 invalid_input y no vota", async () => {
    const espia = vi.spyOn(repo, "votar");
    const r = await leer(await manejarEncuesta(solicitud({ ...VALIDO, count: 99 }), CARTA));
    expect(r).toEqual({ status: 400, cuerpo: { error: "invalid_input" } });
    expect(espia).not.toHaveBeenCalled();
  });

  it("un guess inválido responde 400 y no vota", async () => {
    const espia = vi.spyOn(repo, "votar");
    const r = await leer(await manejarEncuesta(solicitud({ ...VALIDO, guess: "otro" }), CARTA));
    expect(r.status).toBe(400);
    expect(espia).not.toHaveBeenCalled();
  });

  it("JSON mal formado responde 400 y no vota", async () => {
    const espia = vi.spyOn(repo, "votar");
    const r = await leer(await manejarEncuesta(solicitud(null, "{guess:"), CARTA));
    expect(r.status).toBe(400);
    expect(espia).not.toHaveBeenCalled();
  });

  it("un cuerpo mayor de 4096 caracteres responde 400 aunque el JSON sea válido", async () => {
    const espia = vi.spyOn(repo, "votar");
    const crudo = JSON.stringify(VALIDO) + " ".repeat(4100);
    const r = await leer(await manejarEncuesta(solicitud(null, crudo), CARTA));
    expect(r.status).toBe(400);
    expect(espia).not.toHaveBeenCalled();
  });

  it("un evento desconocido responde 404 y no vota", async () => {
    const espia = vi.spyOn(repo, "votar");
    const r = await leer(await manejarEncuesta(solicitud(VALIDO), "no-existe"));
    expect(r).toEqual({ status: 404, cuerpo: { error: "not_found" } });
    expect(espia).not.toHaveBeenCalled();
  });

  it("tras los rechazos, un voto válido es el único que cuenta", async () => {
    await leer(await manejarEncuesta(solicitud({ ...VALIDO, count: 99 }), CARTA));
    await leer(await manejarEncuesta(solicitud({ ...VALIDO, guess: "otro" }), CARTA));
    const r = await leer(await manejarEncuesta(solicitud(VALIDO), CARTA));
    expect(r).toEqual({ status: 200, cuerpo: { nino: 100, nina: 0, total: 1 } });
  });
});
