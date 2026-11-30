import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { crearToken, hashToken } from "@/lib/datos/seguridad";
import { ErrorDatos } from "@/lib/datos/tipos";
import { pagos } from "./soporte-pagos";
import { CARTA, reloj, regalo } from "./soporte-regalos";

const MINUTO = 60_000;

function preparar() {
  const t = reloj();
  const repo = crearRepositorioMemoria({ ahora: t.ahora });
  pagos.repo = repo;
  return { t, repo };
}

async function pagoPendiente(repo: ReturnType<typeof crearRepositorioMemoria>, id = "panales", monto = 5) {
  return repo.crearPago(CARTA, regalo(id), { nombre: "Ana", monto, proveedor: "payphone", lang: "es" });
}

describe("L5 · un pago pendiente reciente bloquea reservar el producto completo", () => {
  it("con un pago pendiente de hace menos de 30 minutos, reservar se rechaza", async () => {
    const { repo } = preparar();
    await pagoPendiente(repo);

    await expect(repo.reservar(CARTA, regalo("panales"), "Luis", hashToken(crearToken()))).rejects.toBeInstanceOf(ErrorDatos);
  });

  it("a los 29 min 59 s sigue bloqueado; a los 30 min exactos se libera con reloj controlado", async () => {
    const { t, repo } = preparar();
    await pagoPendiente(repo);

    t.avanzar(29 * MINUTO + 59_000);
    await expect(repo.reservar(CARTA, regalo("panales"), "Luis", hashToken(crearToken()))).rejects.toBeInstanceOf(ErrorDatos);

    t.avanzar(1000);
    await expect(repo.reservar(CARTA, regalo("panales"), "Luis", hashToken(crearToken()))).resolves.toMatchObject({ gift_id: "panales", status: "activa" });
  });

  it("cancelar el pago pendiente libera la reserva de inmediato, sin esperar", async () => {
    const { repo } = preparar();
    const pago = await pagoPendiente(repo);
    await expect(repo.reservar(CARTA, regalo("panales"), "Luis", hashToken(crearToken()))).rejects.toBeInstanceOf(ErrorDatos);

    await repo.cerrarPago(pago.id, "cancelled");

    await expect(repo.reservar(CARTA, regalo("panales"), "Luis", hashToken(crearToken()))).resolves.toMatchObject({ status: "activa" });
  });

  it("un pago pendiente de otro producto no bloquea esta reserva", async () => {
    const { repo } = preparar();
    await pagoPendiente(repo, "coche");

    await expect(repo.reservar(CARTA, regalo("panales"), "Luis", hashToken(crearToken()))).resolves.toMatchObject({ gift_id: "panales" });
  });
});

describe("L5 · confirmación tardía de un pago que coincidió con una reserva", () => {
  it("mientras la reserva esté vigente, la confirmación se rechaza; al cancelarla se acepta", async () => {
    const { t, repo } = preparar();
    const pago = await pagoPendiente(repo);
    t.avanzar(31 * MINUTO);
    const token = crearToken();
    const reserva = await repo.reservar(CARTA, regalo("panales"), "Luis", hashToken(token));

    await expect(repo.confirmarPago(pago.id, { monto: 5, moneda: "USD" })).rejects.toThrow("No disponible");
    expect((await repo.obtenerPago(pago.id))?.status).toBe("pending");

    await repo.cambiarReserva(CARTA, reserva.id, hashToken(token), "cancelar");

    await expect(repo.confirmarPago(pago.id, { monto: 5, moneda: "USD" })).resolves.toEqual({ nuevo: true });
    expect((await repo.obtenerPago(pago.id))?.status).toBe("paid");
  });
});

describe("L5 · la regla de 30 minutos existe también en la base de datos", () => {
  it("reservar_regalo en 0004 bloquea con pagos pending creados en los últimos 30 minutos", () => {
    const sql = readFileSync("supabase/migrations/0004_pagos.sql", "utf8").toLowerCase();
    expect(sql).toMatch(/status='pending' and created_at>now\(\)-interval '30 minutes'/);
  });
});
