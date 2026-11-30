import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { ErrorDatos } from "@/lib/datos/tipos";
import { procesarEvento } from "@/lib/pagos/procesar";
import { pasarelaPayphone } from "@/lib/pagos/payphone";
import type { EventoPago } from "@/lib/pagos/tipos";
import { pagos } from "./soporte-pagos";
import { CARTA, regalo } from "./soporte-regalos";

const repo = () => pagos.repo!;

async function pagoPayphone(monto = 5) {
  return repo().crearPago(CARTA, regalo("panales"), { nombre: "Ana", monto, proveedor: "payphone", lang: "es" });
}
function evento(pagoId: string, referencia: string | undefined, tipo: EventoPago["tipo"] = "pagado"): EventoPago {
  return { tipo, pagoId, referencia, monto: 5, moneda: "USD", idEvento: `evt-${pagoId}-${tipo}` };
}

beforeEach(() => {
  pagos.repo = crearRepositorioMemoria();
});

describe("L2 · estados terminales", () => {
  it.each(["cancelled", "failed"] as const)("un pago %s no pasa a paid ni por confirmación directa ni por webhook", async (estado) => {
    const pago = await pagoPayphone();
    await repo().cerrarPago(pago.id, estado);

    await expect(repo().confirmarPago(pago.id, { monto: 5, moneda: "USD" })).rejects.toThrow("Estado terminal");
    expect(await procesarEvento(repo(), pasarelaPayphone, evento(pago.id, "9001"))).toBe("ignorado");
    expect((await repo().obtenerPago(pago.id))?.status).toBe(estado);
  });

  it("un pago ya pagado no retrocede a cancelado por un cierre posterior", async () => {
    const pago = await pagoPayphone();
    await procesarEvento(repo(), pasarelaPayphone, evento(pago.id, "9100"));

    await repo().cerrarPago(pago.id, "cancelled");

    expect((await repo().obtenerPago(pago.id))?.status).toBe("paid");
  });
});

describe("L2 · provider_ref única e inmutable por pago", () => {
  it("dos pagos con la misma referencia: el segundo se rechaza y queda sin referencia", async () => {
    const primero = await pagoPayphone();
    const segundo = await pagoPayphone();
    await repo().asignarReferenciaPago(primero.id, "555");

    await expect(repo().asignarReferenciaPago(segundo.id, "555")).rejects.toBeInstanceOf(ErrorDatos);
    expect((await repo().obtenerPago(segundo.id))?.provider_ref).toBeNull();
  });

  it("confirmar un pago con una referencia que ya tiene otro pago se rechaza", async () => {
    const ocupado = await pagoPayphone();
    const pendiente = await pagoPayphone();
    await repo().asignarReferenciaPago(ocupado.id, "777");

    await expect(procesarEvento(repo(), pasarelaPayphone, evento(pendiente.id, "777"))).rejects.toThrow("Referencia no coincide");
    expect((await repo().obtenerPago(pendiente.id))?.status).toBe("pending");
  });

  it("una referencia asignada no se cambia: la misma se acepta, una distinta se rechaza", async () => {
    const pago = await pagoPayphone();
    await repo().asignarReferenciaPago(pago.id, "A1");

    await expect(repo().asignarReferenciaPago(pago.id, "A1")).resolves.toBeUndefined();
    await expect(repo().asignarReferenciaPago(pago.id, "B2")).rejects.toBeInstanceOf(ErrorDatos);
    expect((await repo().obtenerPago(pago.id))?.provider_ref).toBe("A1");
  });

  it("un webhook con referencia distinta de la asignada no paga el pago", async () => {
    const pago = await pagoPayphone();
    await repo().asignarReferenciaPago(pago.id, "A1");

    await expect(procesarEvento(repo(), pasarelaPayphone, evento(pago.id, "B2"))).rejects.toThrow("Referencia no coincide");
    await expect(repo().confirmarPago(pago.id, { monto: 5, moneda: "USD" })).rejects.toThrow("Referencia no coincide");
    expect((await repo().obtenerPago(pago.id))?.status).toBe("pending");
  });

  it("el mismo webhook repetido con la misma referencia es duplicado y no suma dos veces", async () => {
    const pago = await pagoPayphone();
    const primero = await procesarEvento(repo(), pasarelaPayphone, evento(pago.id, "9200"));
    const segundo = await procesarEvento(repo(), pasarelaPayphone, evento(pago.id, "9200"));

    expect([primero, segundo]).toEqual(["procesado", "duplicado"]);
    const producto = (await repo().listarRegalos(CARTA, [regalo("panales")]))[0];
    expect(producto.aportado).toBe(5);
  });

  it("la migración 0004 garantiza unicidad y referencia inmutable también en la base de datos", () => {
    const sql = readFileSync("supabase/migrations/0004_pagos.sql", "utf8").toLowerCase();
    expect(sql).toMatch(/unique\(provider,\s*provider_ref\)/);
    expect(sql).toMatch(/old\.provider_ref is not null and new\.provider_ref is distinct from old\.provider_ref/);
    expect(sql).toMatch(/create trigger payments_referencia_inmutable before update on public\.payments/);
    expect(sql).toMatch(/provider_ref is distinct from p_ref/);
  });
});
