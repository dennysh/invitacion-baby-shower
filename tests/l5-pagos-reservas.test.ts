import { describe, expect, it } from "vitest";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { buscarEvento } from "@/lib/eventos";
import { crearToken, hashToken } from "@/lib/datos/seguridad";
import { pagos } from "./soporte-pagos";
import { reloj, regalo } from "./soporte-regalos";

describe("L5 · convivencia con reservas", () => {
  it("reserva vigente bloquea aportes parciales; aportes parciales bloquean reserva; vencida libera", async () => {
    const t = reloj(); const repo = crearRepositorioMemoria({ ahora: t.ahora }); pagos.repo = repo;
    const ev = buscarEvento("ana-y-leo-carta")!; const g = regalo("panales");
    await repo.reservar(ev.slug, g, "Ana", hashToken(crearToken()));
    await expect(repo.crearPago(ev.slug, g, { nombre: "Luis", monto: 1, proveedor: "paypal", lang: "es" })).rejects.toThrow();
    const otro = crearRepositorioMemoria({ ahora: t.ahora });
    const aporte = await otro.crearPago(ev.slug, g, { nombre: "Ana", monto: 1, proveedor: "paypal", lang: "es" });
    await otro.confirmarPago(aporte.id, { monto: 1, moneda: "USD" });
    await expect(otro.reservar(ev.slug, g, "Luis", hashToken(crearToken()))).rejects.toThrow();
    t.avanzar(24 * 60 * 60 * 1000);
    await expect(repo.crearPago(ev.slug, g, { nombre: "Luis", monto: 1, proveedor: "paypal", lang: "es" })).resolves.toMatchObject({ status: "pending" });
  });
});
