import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Repositorio } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { calcularEstadoRegalo } from "@/lib/datos/estado";
import { crearToken, hashToken } from "@/lib/datos/seguridad";
import { manejarPeticion } from "@/lib/datos/http";
import { CARTA, evento, leer, reloj, regalo, solicitud } from "./soporte-regalos";

vi.mock("server-only", () => ({}));

const soporte = vi.hoisted(() => ({ repo: undefined as Repositorio | undefined }));
vi.mock("@/lib/datos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/datos")>()),
  obtenerRepositorio: () => {
    if (!soporte.repo) throw new Error("Repositorio de prueba no preparado");
    return soporte.repo;
  },
}));

const AHORA = new Date("2027-03-01T12:00:00.000Z");
const efectivo = regalo("aporte");
const vigente = new Date(AHORA.getTime() + 86_400_000).toISOString();

describe("L5 · efectivo en el cálculo de estado", () => {
  it("el catálogo define el aporte en efectivo sin precio fijo", () => {
    expect(efectivo.tipo).toBe("efectivo");
    expect(efectivo.precio).toBe(0);
  });

  it.each([
    ["sin reservas ni aportes", [], []],
    ["con una reserva activa vigente", [{ gift_id: "aporte", status: "activa", expires_at: vigente }], []],
    ["con una reserva completada", [{ gift_id: "aporte", status: "completada", expires_at: vigente }], []],
    ["con aportes que superan cualquier precio", [], [{ gift_id: "aporte", amount: 10_000 }]],
  ])("sigue disponible %s", (_descripcion, reservas, aportes) => {
    expect(calcularEstadoRegalo(efectivo, reservas, aportes, AHORA)).toBe("disponible");
  });

  it("nunca produce completado ni parcialmente financiado", () => {
    const reservas = [{ gift_id: "aporte", status: "completada", expires_at: vigente }];
    const aportes = [{ gift_id: "aporte", amount: 0 }, { gift_id: "aporte", amount: 1 }];
    expect(calcularEstadoRegalo(efectivo, reservas, aportes, AHORA)).not.toBe("completado");
    expect(calcularEstadoRegalo(efectivo, reservas, aportes, AHORA)).not.toBe("parcialmente financiado");
  });
});

describe("L5 · efectivo en el repositorio y la API", () => {
  let repo: Repositorio;

  beforeEach(() => {
    repo = crearRepositorioMemoria({
      ahora: reloj("2027-03-01T12:00:00.000Z").ahora,
      aportes: [{ event_slug: CARTA, gift_id: "aporte", amount: 500 }],
    });
    soporte.repo = repo;
  });

  it("la lista muestra el efectivo como disponible aunque tenga aportes registrados", async () => {
    const lista = await repo.listarRegalos(CARTA, evento().regalos);
    expect(lista.find((g) => g.id === "aporte")?.estado).toBe("disponible");
  });

  it("reservar el efectivo por API responde 409 y no crea reserva", async () => {
    const r = await leer(await manejarPeticion(solicitud({ nombre: "Ana" }), { slug: CARTA, id: "aporte" }, "reservar"));
    expect(r).toEqual({ status: 409, cuerpo: { error: "not_available" } });

    const lista = await repo.listarRegalos(CARTA, evento().regalos);
    expect(lista.find((g) => g.id === "aporte")?.estado).toBe("disponible");
  });

  it("reservar el efectivo en el repositorio lanza ErrorDatos", async () => {
    await expect(repo.reservar(CARTA, efectivo, "Ana", hashToken(crearToken()))).rejects.toThrow();
  });
});
