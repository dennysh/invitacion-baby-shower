import { describe, expect, it } from "vitest";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { buscarEvento } from "@/lib/eventos";
import { pagos } from "./soporte-pagos";
import { regalo } from "./soporte-regalos";

describe("L3 · financiación y muro", () => {
  it("suma aportes parciales, limita visualmente al precio y efectivo nunca se completa", async () => {
    const repo = crearRepositorioMemoria(); pagos.repo = repo;
    const ev = buscarEvento("ana-y-leo-carta")!;
    const producto = regalo("panales");
    const a = await repo.crearPago(ev.slug, producto, { nombre: "Ana", monto: 10, proveedor: "paypal", lang: "es" });
    await repo.confirmarPago(a.id, { monto: 10, moneda: "USD" });
    expect(await repo.listarRegalos(ev.slug, ev.regalos)).toContainEqual(expect.objectContaining({ id: "panales", estado: "parcialmente financiado", aportado: 10 }));
    const b = await repo.crearPago(ev.slug, producto, { nombre: "Luis", monto: 25, proveedor: "paypal", lang: "es" });
    await repo.confirmarPago(b.id, { monto: 25, moneda: "USD" });
    expect(await repo.listarRegalos(ev.slug, ev.regalos)).toContainEqual(expect.objectContaining({ id: "panales", estado: "completado", aportado: 35 }));
    const cash = await repo.crearPago(ev.slug, regalo("aporte"), { nombre: "Eva", monto: 5, proveedor: "paypal", lang: "es" });
    await repo.confirmarPago(cash.id, { monto: 5, moneda: "USD" });
    expect(await repo.listarRegalos(ev.slug, ev.regalos)).toContainEqual(expect.objectContaining({ id: "aporte", estado: "disponible" }));
    expect(await repo.listarMuro(ev.slug)).toEqual(expect.arrayContaining([expect.objectContaining({ nombre: "Ana" })]));
  });
});
