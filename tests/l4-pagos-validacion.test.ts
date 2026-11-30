import { describe, expect, it, vi } from "vitest";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { esquemaCrearPago } from "@/lib/datos/validacion";
import { buscarEvento } from "@/lib/eventos";
import { ENCABEZADO_FIRMA_SIMULADA, firmarEventoSimulado, pasarelaSimulada } from "@/lib/pagos/simulada";
import { procesarEvento } from "@/lib/pagos/procesar";
import { pagos } from "./soporte-pagos";
import { regalo } from "./soporte-regalos";

describe("L4 · límites y datos confiables del servidor", () => {
  it("rechaza moneda/campos extra, honeypot ocupado y montos fuera de límites", async () => {
    process.env.PAYMENTS_PROVIDER = "simulada"; vi.stubEnv("NODE_ENV", "test");
    const base = { gift_id: "aporte", nombre: "Ana", monto: 5, proveedor: "paypal", lang: "es" };
    expect(esquemaCrearPago.safeParse({ ...base, currency: "EUR" }).success).toBe(false);
    expect(esquemaCrearPago.safeParse({ ...base, extra: true }).success).toBe(false);
    expect(esquemaCrearPago.safeParse({ ...base, website: "bot" }).success).toBe(false);
    expect(esquemaCrearPago.safeParse({ ...base, website: "" }).success).toBe(true);
    const repo = crearRepositorioMemoria(); pagos.repo = repo; const ev = buscarEvento("ana-y-leo-carta")!;
    for (const monto of [4.99, 2000.01]) await expect(repo.crearPago(ev.slug, regalo("aporte"), { nombre: "Ana", monto, proveedor: "paypal", lang: "es" })).rejects.toThrow();
    const pago = await repo.crearPago(ev.slug, regalo("aporte"), { nombre: "Ana", monto: 5, proveedor: "paypal", lang: "es" });
    const cuerpo = JSON.stringify({ tipo: "pagado", pagoId: pago.id, monto: 6, moneda: "USD", idEvento: "e" });
    const evPago = await pasarelaSimulada.verificarWebhook({ cuerpo, encabezados: new Headers({ [ENCABEZADO_FIRMA_SIMULADA]: firmarEventoSimulado(cuerpo) }), url: new URL("http://local") });
    await expect(procesarEvento(repo, pasarelaSimulada, evPago!)).rejects.toThrow();
  });
});
