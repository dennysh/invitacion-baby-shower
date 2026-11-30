import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Repositorio } from "@/lib/datos/tipos";
import { ErrorDatos } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { crearToken, hashToken } from "@/lib/datos/seguridad";
import { manejarPeticion } from "@/lib/datos/http";
import { CARTA, CAJITA, evento, leer, reloj, regalo, solicitud } from "./soporte-regalos";

vi.mock("server-only", () => ({}));

const soporte = vi.hoisted(() => ({ repo: undefined as Repositorio | undefined }));
vi.mock("@/lib/datos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/datos")>()),
  obtenerRepositorio: () => {
    if (!soporte.repo) throw new Error("Repositorio de prueba no preparado");
    return soporte.repo;
  },
}));

const DIA_MS = 24 * 60 * 60 * 1000;

describe("L2 · ciclo de vida de una reserva (repositorio en memoria)", () => {
  let repo: Repositorio;
  let t: ReturnType<typeof reloj>;

  beforeEach(() => {
    t = reloj("2027-03-01T12:00:00.000Z");
    repo = crearRepositorioMemoria({ ahora: t.ahora });
    soporte.repo = repo;
  });

  async function estadoDe(id: string, slug = CARTA): Promise<string | undefined> {
    const lista = await repo.listarRegalos(slug, evento(slug).regalos);
    return lista.find((g) => g.id === id)?.estado;
  }

  it("disponible → reservado → completado", async () => {
    expect(await estadoDe("panales")).toBe("disponible");

    const token = crearToken();
    const reserva = await repo.reservar(CARTA, regalo("panales"), "Ana", hashToken(token));
    expect(reserva.status).toBe("activa");
    expect(await estadoDe("panales")).toBe("reservado");

    await repo.cambiarReserva(CARTA, reserva.id, hashToken(token), "enviado");
    expect(await estadoDe("panales")).toBe("completado");
  });

  it("la reserva dura exactamente 24 horas", async () => {
    const inicio = t.ahora().getTime();
    const reserva = await repo.reservar(CARTA, regalo("coche"), "Ana", hashToken(crearToken()));
    expect(new Date(reserva.expires_at).getTime() - inicio).toBe(DIA_MS);
  });

  it("un regalo reservado no se puede volver a reservar", async () => {
    await repo.reservar(CARTA, regalo("panales"), "Ana", hashToken(crearToken()));
    await expect(repo.reservar(CARTA, regalo("panales"), "Luis", hashToken(crearToken()))).rejects.toBeInstanceOf(ErrorDatos);
  });

  it("un regalo completado no se puede reservar ni cancelar", async () => {
    const token = crearToken();
    const reserva = await repo.reservar(CARTA, regalo("panales"), "Ana", hashToken(token));
    await repo.cambiarReserva(CARTA, reserva.id, hashToken(token), "enviado");

    await expect(repo.reservar(CARTA, regalo("panales"), "Luis", hashToken(crearToken()))).rejects.toBeInstanceOf(ErrorDatos);
    await expect(repo.cambiarReserva(CARTA, reserva.id, hashToken(token), "cancelar")).rejects.toBeInstanceOf(ErrorDatos);
    expect(await estadoDe("panales")).toBe("completado");
  });

  it("cancelar devuelve el regalo a disponible y permite una nueva reserva", async () => {
    const token = crearToken();
    const reserva = await repo.reservar(CARTA, regalo("panales"), "Ana", hashToken(token));
    await repo.cambiarReserva(CARTA, reserva.id, hashToken(token), "cancelar");
    expect(await estadoDe("panales")).toBe("disponible");

    await expect(repo.reservar(CARTA, regalo("panales"), "Luis", hashToken(crearToken()))).resolves.toMatchObject({ status: "activa" });
  });

  it("a las 24 horas menos 1 ms sigue reservado; al cumplirse 24 horas vuelve a disponible (reloj simulado)", async () => {
    await repo.reservar(CARTA, regalo("panales"), "Ana", hashToken(crearToken()));

    t.avanzar(DIA_MS - 1);
    expect(await estadoDe("panales")).toBe("reservado");

    t.avanzar(1);
    expect(await estadoDe("panales")).toBe("disponible");
  });

  it("una reserva vencida no puede confirmarse ni cancelarse, aunque el token sea correcto", async () => {
    const token = crearToken();
    const reserva = await repo.reservar(CARTA, regalo("panales"), "Ana", hashToken(token));
    t.avanzar(DIA_MS + 1000);

    await expect(repo.cambiarReserva(CARTA, reserva.id, hashToken(token), "enviado")).rejects.toBeInstanceOf(ErrorDatos);
    await expect(repo.cambiarReserva(CARTA, reserva.id, hashToken(token), "cancelar")).rejects.toBeInstanceOf(ErrorDatos);
    expect(await estadoDe("panales")).toBe("disponible");
  });

  it("tras vencer, otro invitado puede reservar y el token de la reserva vencida no actúa sobre la nueva", async () => {
    const tokenViejo = crearToken();
    await repo.reservar(CARTA, regalo("panales"), "Ana", hashToken(tokenViejo));
    t.avanzar(DIA_MS);

    const nueva = await repo.reservar(CARTA, regalo("panales"), "Luis", hashToken(crearToken()));
    expect(await estadoDe("panales")).toBe("reservado");
    await expect(repo.cambiarReserva(CARTA, nueva.id, hashToken(tokenViejo), "enviado")).rejects.toBeInstanceOf(ErrorDatos);
    expect(await estadoDe("panales")).toBe("reservado");
  });

  it("solo el token correcto confirma la reserva", async () => {
    const token = crearToken();
    const reserva = await repo.reservar(CARTA, regalo("panales"), "Ana", hashToken(token));

    await expect(repo.cambiarReserva(CARTA, reserva.id, hashToken(crearToken()), "enviado")).rejects.toBeInstanceOf(ErrorDatos);
    expect(await estadoDe("panales")).toBe("reservado");

    await repo.cambiarReserva(CARTA, reserva.id, hashToken(token), "enviado");
    expect(await estadoDe("panales")).toBe("completado");
  });

  it("solo el token correcto cancela la reserva", async () => {
    const token = crearToken();
    const reserva = await repo.reservar(CARTA, regalo("panales"), "Ana", hashToken(token));

    await expect(repo.cambiarReserva(CARTA, reserva.id, hashToken(crearToken()), "cancelar")).rejects.toBeInstanceOf(ErrorDatos);
    expect(await estadoDe("panales")).toBe("reservado");
  });

  it("una reserva de un evento no puede tocarse desde otro evento", async () => {
    const token = crearToken();
    const reserva = await repo.reservar(CARTA, regalo("panales"), "Ana", hashToken(token));
    await expect(repo.cambiarReserva(CAJITA, reserva.id, hashToken(token), "enviado")).rejects.toBeInstanceOf(ErrorDatos);
    expect(await estadoDe("panales", CARTA)).toBe("reservado");
  });
});

describe("L2 · API de reservas (manejarPeticion)", () => {
  let repo: Repositorio;
  let t: ReturnType<typeof reloj>;

  beforeEach(() => {
    t = reloj("2027-03-01T12:00:00.000Z");
    repo = crearRepositorioMemoria({ ahora: t.ahora });
    soporte.repo = repo;
  });

  async function reservar(id: string, nombre = "Ana") {
    const r = await leer(await manejarPeticion(solicitud({ nombre }), { slug: CARTA, id }, "reservar"));
    return r;
  }

  it("reservar responde 201 con id, token, vencimiento a 24 h y monto del catálogo", async () => {
    const r = await reservar("panales");
    expect(r.status).toBe(201);
    expect(r.cuerpo.token).toMatch(/^[a-f0-9]{64}$/);
    expect(r.cuerpo.monto).toBe(35);
    expect(new Date(String(r.cuerpo.vence)).getTime() - t.ahora().getTime()).toBe(DIA_MS);
  });

  it("reservar un regalo ya reservado responde 409", async () => {
    await reservar("panales");
    const r = await reservar("panales", "Luis");
    expect(r).toEqual({ status: 409, cuerpo: { error: "not_available" } });
  });

  it("reservar un regalo completado responde 409", async () => {
    const primera = await reservar("panales");
    const id = String(primera.cuerpo.id);
    const token = String(primera.cuerpo.token);
    await manejarPeticion(solicitud({ token }), { slug: CARTA, id }, "enviado");

    expect((await reservar("panales", "Luis")).status).toBe(409);
  });

  it("cancelar con token incorrecto responde 409 y no libera el regalo", async () => {
    const { cuerpo } = await reservar("panales");
    const r = await leer(await manejarPeticion(solicitud({ token: "a".repeat(64) }), { slug: CARTA, id: String(cuerpo.id) }, "cancelar"));
    expect(r).toEqual({ status: 409, cuerpo: { error: "not_available" } });
    expect(await repo.listarRegalos(CARTA, [regalo("panales")])).toMatchObject([{ estado: "reservado" }]);
  });

  it("confirmar con token de otra reserva responde 409", async () => {
    const a = await reservar("panales", "Ana");
    const b = await reservar("coche", "Luis");
    const r = await leer(await manejarPeticion(solicitud({ token: b.cuerpo.token }), { slug: CARTA, id: String(a.cuerpo.id) }, "enviado"));
    expect(r.status).toBe(409);
  });

  it("cancelar con token correcto responde 200, libera el regalo y el token no sirve de nuevo", async () => {
    const { cuerpo } = await reservar("panales");
    const id = String(cuerpo.id);
    const token = String(cuerpo.token);

    const primera = await leer(await manejarPeticion(solicitud({ token }), { slug: CARTA, id }, "cancelar"));
    expect(primera).toEqual({ status: 200, cuerpo: { ok: true } });
    expect(await repo.listarRegalos(CARTA, [regalo("panales")])).toMatchObject([{ estado: "disponible" }]);

    const segunda = await leer(await manejarPeticion(solicitud({ token }), { slug: CARTA, id }, "enviado"));
    expect(segunda.status).toBe(409);
  });

  it("confirmar con token correcto responde 200 y marca completado", async () => {
    const { cuerpo } = await reservar("panales");
    const r = await leer(await manejarPeticion(solicitud({ token: cuerpo.token }), { slug: CARTA, id: String(cuerpo.id) }, "enviado"));
    expect(r).toEqual({ status: 200, cuerpo: { ok: true } });
    expect(await repo.listarRegalos(CARTA, [regalo("panales")])).toMatchObject([{ estado: "completado" }]);
  });

  it("una reserva vencida no se puede confirmar por HTTP", async () => {
    const { cuerpo } = await reservar("panales");
    t.avanzar(DIA_MS);
    const r = await leer(await manejarPeticion(solicitud({ token: cuerpo.token }), { slug: CARTA, id: String(cuerpo.id) }, "enviado"));
    expect(r.status).toBe(409);
  });

  it("un token con formato inválido responde 400", async () => {
    const { cuerpo } = await reservar("panales");
    for (const token of ["corto", "A".repeat(64), "f".repeat(63), 12345]) {
      const r = await leer(await manejarPeticion(solicitud({ token }), { slug: CARTA, id: String(cuerpo.id) }, "cancelar"));
      expect(r.status).toBe(400);
    }
  });

  it("un id de reserva con formato inválido responde 400", async () => {
    const { cuerpo } = await reservar("panales");
    const r = await leer(await manejarPeticion(solicitud({ token: cuerpo.token }), { slug: CARTA, id: "no-es-uuid" }, "cancelar"));
    expect(r.status).toBe(400);
  });

  it("un id de reserva inexistente responde 409", async () => {
    const r = await leer(
      await manejarPeticion(solicitud({ token: "a".repeat(64) }), { slug: CARTA, id: "00000000-0000-4000-8000-000000000000" }, "cancelar"),
    );
    expect(r.status).toBe(409);
  });

  it("una reserva de la carta no se puede confirmar desde la cajita", async () => {
    const { cuerpo } = await reservar("panales");
    const r = await leer(await manejarPeticion(solicitud({ token: cuerpo.token }), { slug: CAJITA, id: String(cuerpo.id) }, "enviado"));
    expect(r.status).toBe(409);
  });
});
