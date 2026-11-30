import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Repositorio } from "@/lib/datos/tipos";
import { ErrorDatos } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { crearToken, hashToken } from "@/lib/datos/seguridad";
import { manejarPeticion } from "@/lib/datos/http";
import { CARTA, leer, reloj, regalo, solicitud } from "./soporte-regalos";

vi.mock("server-only", () => ({}));

const soporte = vi.hoisted(() => ({ repo: undefined as Repositorio | undefined }));
vi.mock("@/lib/datos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/datos")>()),
  obtenerRepositorio: () => {
    if (!soporte.repo) throw new Error("Repositorio de prueba no preparado");
    return soporte.repo;
  },
}));

describe("L3 · concurrencia en memoria", () => {
  let repo: Repositorio;

  beforeEach(() => {
    repo = crearRepositorioMemoria({ ahora: reloj().ahora });
    soporte.repo = repo;
  });

  it("dos reservas simultáneas del mismo regalo: exactamente una gana", async () => {
    const resultados = await Promise.allSettled([
      repo.reservar(CARTA, regalo("panales"), "Ana", hashToken(crearToken())),
      repo.reservar(CARTA, regalo("panales"), "Luis", hashToken(crearToken())),
    ]);

    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const perdedora = resultados.find((r) => r.status === "rejected");
    expect(perdedora?.status === "rejected" && perdedora.reason).toBeInstanceOf(ErrorDatos);
  });

  it("con 20 reservas simultáneas gana una sola y la lista muestra el regalo reservado", async () => {
    const intentos = Array.from({ length: 20 }, (_, i) =>
      repo.reservar(CARTA, regalo("coche"), `Invitado ${i}`, hashToken(crearToken())),
    );
    const resultados = await Promise.allSettled(intentos);

    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const lista = await repo.listarRegalos(CARTA, [regalo("coche")]);
    expect(lista[0]?.estado).toBe("reservado");
  });

  it("confirmar y cancelar la misma reserva a la vez: exactamente una operación gana", async () => {
    const token = crearToken();
    const reserva = await repo.reservar(CARTA, regalo("panales"), "Ana", hashToken(token));

    const resultados = await Promise.allSettled([
      repo.cambiarReserva(CARTA, reserva.id, hashToken(token), "enviado"),
      repo.cambiarReserva(CARTA, reserva.id, hashToken(token), "cancelar"),
    ]);

    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const lista = await repo.listarRegalos(CARTA, [regalo("panales")]);
    expect(["completado", "disponible"]).toContain(lista[0]?.estado);
  });
});

describe("L3 · concurrencia por HTTP (manejarPeticion)", () => {
  beforeEach(() => {
    soporte.repo = crearRepositorioMemoria({ ahora: reloj().ahora });
  });

  it("dos POST simultáneos a reservar el mismo regalo: uno responde 201 y el otro 409", async () => {
    const [a, b] = await Promise.all([
      manejarPeticion(solicitud({ nombre: "Ana" }), { slug: CARTA, id: "panales" }, "reservar").then(leer),
      manejarPeticion(solicitud({ nombre: "Luis" }), { slug: CARTA, id: "panales" }, "reservar").then(leer),
    ]);

    expect([a.status, b.status].sort()).toEqual([201, 409]);
    const perdedora = a.status === 409 ? a : b;
    expect(perdedora.cuerpo).toEqual({ error: "not_available" });
  });

  it("la reserva ganadora sigue siendo confirmable con su token", async () => {
    const [a, b] = await Promise.all([
      manejarPeticion(solicitud({ nombre: "Ana" }), { slug: CARTA, id: "moises" }, "reservar").then(leer),
      manejarPeticion(solicitud({ nombre: "Luis" }), { slug: CARTA, id: "moises" }, "reservar").then(leer),
    ]);
    const ganadora = a.status === 201 ? a : b;

    const confirmar = await leer(
      await manejarPeticion(solicitud({ token: ganadora.cuerpo.token }), { slug: CARTA, id: String(ganadora.cuerpo.id) }, "enviado"),
    );
    expect(confirmar.status).toBe(200);
  });
});
