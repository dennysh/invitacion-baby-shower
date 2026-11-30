import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Repositorio } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { esquemaReserva, esquemaRsvp } from "@/lib/datos/validacion";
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

const rsvpValido = { nombre: "Ana Pérez", asiste: true, acompanantes: 2, mensaje: "¡Nos vemos!" };
const reservaValida = { nombre: "Ana Pérez" };

describe("L1 · esquemaRsvp", () => {
  it("acepta datos válidos con asistencia y sin asistencia", () => {
    expect(esquemaRsvp.safeParse(rsvpValido).success).toBe(true);
    expect(esquemaRsvp.safeParse({ nombre: "Ana", asiste: false, acompanantes: 0 }).success).toBe(true);
  });

  it("acepta un nombre de 2 y de 80 caracteres", () => {
    expect(esquemaRsvp.safeParse({ ...rsvpValido, nombre: "Al" }).success).toBe(true);
    expect(esquemaRsvp.safeParse({ ...rsvpValido, nombre: "a".repeat(80) }).success).toBe(true);
  });

  it("rechaza un nombre de 1 o de 81 caracteres", () => {
    expect(esquemaRsvp.safeParse({ ...rsvpValido, nombre: "A" }).success).toBe(false);
    expect(esquemaRsvp.safeParse({ ...rsvpValido, nombre: "a".repeat(81) }).success).toBe(false);
  });

  it("rechaza un nombre vacío o formado solo por espacios", () => {
    expect(esquemaRsvp.safeParse({ ...rsvpValido, nombre: "" }).success).toBe(false);
    expect(esquemaRsvp.safeParse({ ...rsvpValido, nombre: "   " }).success).toBe(false);
  });

  it("recorta espacios del nombre antes de validar la longitud", () => {
    const resultado = esquemaRsvp.safeParse({ ...rsvpValido, nombre: "  Al  " });
    expect(resultado.success).toBe(true);
    if (resultado.success) expect(resultado.data.nombre).toBe("Al");
  });

  it("acepta un mensaje de 280 caracteres y rechaza 281", () => {
    expect(esquemaRsvp.safeParse({ ...rsvpValido, mensaje: "m".repeat(280) }).success).toBe(true);
    expect(esquemaRsvp.safeParse({ ...rsvpValido, mensaje: "m".repeat(281) }).success).toBe(false);
  });

  it("trata el mensaje como opcional: se omite o va vacío", () => {
    expect(esquemaRsvp.safeParse({ nombre: "Ana", asiste: true, acompanantes: 0 }).success).toBe(true);
    expect(esquemaRsvp.safeParse({ ...rsvpValido, mensaje: "" }).success).toBe(true);
  });

  it.each([0, 10])("acepta %i acompañantes cuando asiste", (acompanantes) => {
    expect(esquemaRsvp.safeParse({ ...rsvpValido, acompanantes }).success).toBe(true);
  });

  it.each([-1, 11, 1.5])("rechaza %s acompañantes cuando asiste", (acompanantes) => {
    expect(esquemaRsvp.safeParse({ ...rsvpValido, acompanantes }).success).toBe(false);
  });

  it("rechaza acompañantes distintos de cero cuando no asiste", () => {
    expect(esquemaRsvp.safeParse({ nombre: "Ana", asiste: false, acompanantes: 1 }).success).toBe(false);
  });

  it.each([
    ["nombre numérico", { ...rsvpValido, nombre: 123 }],
    ["nombre nulo", { ...rsvpValido, nombre: null }],
    ["asiste como texto", { ...rsvpValido, asiste: "si" }],
    ["asiste ausente", { nombre: "Ana", acompanantes: 0 }],
    ["acompañantes como texto", { ...rsvpValido, acompanantes: "2" }],
    ["acompañantes ausentes", { nombre: "Ana", asiste: true }],
    ["mensaje numérico", { ...rsvpValido, mensaje: 42 }],
  ])("rechaza tipos incorrectos: %s", (_nombre, cuerpo) => {
    expect(esquemaRsvp.safeParse(cuerpo).success).toBe(false);
  });

  it.each([null, [], "texto"])("rechaza un cuerpo que no es objeto: %j", (cuerpo) => {
    expect(esquemaRsvp.safeParse(cuerpo).success).toBe(false);
  });

  it.each(["price", "status", "amount", "monto", "correo", "token", "id"])("rechaza el campo extra %s", (campo) => {
    expect(esquemaRsvp.safeParse({ ...rsvpValido, [campo]: 1 }).success).toBe(false);
  });

  it("el honeypot debe ir vacío", () => {
    expect(esquemaRsvp.safeParse({ ...rsvpValido, website: "" }).success).toBe(true);
    expect(esquemaRsvp.safeParse({ ...rsvpValido, website: "http://spam.example" }).success).toBe(false);
  });
});

describe("L1 · esquemaReserva", () => {
  it("acepta un nombre válido", () => {
    expect(esquemaReserva.safeParse(reservaValida).success).toBe(true);
  });

  it("acepta 2 y 80 caracteres; rechaza 1 y 81", () => {
    expect(esquemaReserva.safeParse({ nombre: "Al" }).success).toBe(true);
    expect(esquemaReserva.safeParse({ nombre: "a".repeat(80) }).success).toBe(true);
    expect(esquemaReserva.safeParse({ nombre: "A" }).success).toBe(false);
    expect(esquemaReserva.safeParse({ nombre: "a".repeat(81) }).success).toBe(false);
  });

  it("rechaza vacío, no texto y ausente", () => {
    expect(esquemaReserva.safeParse({ nombre: "" }).success).toBe(false);
    expect(esquemaReserva.safeParse({ nombre: 12 }).success).toBe(false);
    expect(esquemaReserva.safeParse({}).success).toBe(false);
  });

  it.each(["price", "status", "amount", "monto", "token", "precio"])("rechaza el campo extra %s", (campo) => {
    expect(esquemaReserva.safeParse({ ...reservaValida, [campo]: 1 }).success).toBe(false);
  });
});

describe("L1 · manejarPeticion (HTTP)", () => {
  let repo: Repositorio;

  beforeEach(() => {
    const t = reloj();
    repo = crearRepositorioMemoria({ ahora: t.ahora });
    soporte.repo = repo;
  });

  const params = (id?: string) => ({ slug: CARTA, id });

  it("RSVP válido responde 201", async () => {
    const r = await leer(await manejarPeticion(solicitud(rsvpValido), params(), "rsvp"));
    expect(r).toEqual({ status: 201, cuerpo: { ok: true } });
  });

  it("RSVP con un campo extra responde 400 invalid_input", async () => {
    const r = await leer(await manejarPeticion(solicitud({ ...rsvpValido, status: "confirmado" }), params(), "rsvp"));
    expect(r).toEqual({ status: 400, cuerpo: { error: "invalid_input" } });
  });

  it("RSVP con JSON mal formado responde 400", async () => {
    const r = await leer(await manejarPeticion(solicitud(null, "{nombre:"), params(), "rsvp"));
    expect(r.status).toBe(400);
  });

  it("RSVP con cuerpo mayor de 4096 caracteres responde 400 aunque el JSON sea válido", async () => {
    const crudo = JSON.stringify(rsvpValido) + " ".repeat(4100);
    const r = await leer(await manejarPeticion(solicitud(null, crudo), params(), "rsvp"));
    expect(r.status).toBe(400);
  });

  it("RSVP sin asistencia con acompañantes responde 400", async () => {
    const r = await leer(await manejarPeticion(solicitud({ nombre: "Ana", asiste: false, acompanantes: 2 }), params(), "rsvp"));
    expect(r.status).toBe(400);
  });

  it("reservar con campos que intentan fijar el monto responde 400 y no crea reserva", async () => {
    for (const extra of [{ price: 1 }, { amount: 1 }, { status: "completada" }]) {
      const r = await leer(await manejarPeticion(solicitud({ ...reservaValida, ...extra }), params("panales"), "reservar"));
      expect(r.status).toBe(400);
    }
    const lista = await repo.listarRegalos(CARTA, [regalo("panales")]);
    expect(lista[0]?.estado).toBe("disponible");
  });

  it("reservar válido usa el monto del catálogo aunque el cuerpo no lo mencione", async () => {
    const r = await leer(await manejarPeticion(solicitud(reservaValida), params("panales"), "reservar"));
    expect(r.status).toBe(201);
    expect(r.cuerpo.monto).toBe(regalo("panales").precio);
    expect(r.cuerpo.monto).toBe(35);
  });

  it("reservar con nombre de 1 carácter responde 400", async () => {
    const r = await leer(await manejarPeticion(solicitud({ nombre: "A" }), params("panales"), "reservar"));
    expect(r).toEqual({ status: 400, cuerpo: { error: "invalid_input" } });
  });

  it("reservar un regalo inexistente responde 409 not_available", async () => {
    const r = await leer(await manejarPeticion(solicitud(reservaValida), params("no-existe"), "reservar"));
    expect(r).toEqual({ status: 409, cuerpo: { error: "not_available" } });
  });

  it("un evento desconocido responde 404", async () => {
    const r = await leer(await manejarPeticion(solicitud(rsvpValido), { slug: "no-existe" }, "rsvp"));
    expect(r).toEqual({ status: 404, cuerpo: { error: "not_found" } });
  });
});
