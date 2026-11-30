import { describe, expect, it, vi } from "vitest";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { buscarEvento } from "@/lib/eventos";
import { ENCABEZADO_FIRMA_SIMULADA, firmarEventoSimulado, pasarelaSimulada } from "@/lib/pagos/simulada";
import { procesarEvento } from "@/lib/pagos/procesar";
import { pagos } from "./soporte-pagos";
import { regalo } from "./soporte-regalos";

describe("L2 · webhook idempotente", () => {
  it("repetir el mismo webhook crea una sola contribución y pago ya cancelado no pasa a paid", async () => {
    vi.stubEnv("NODE_ENV", "test"); process.env.PAYMENTS_PROVIDER = "simulada"; pagos.repo = crearRepositorioMemoria();
    const evento = buscarEvento("ana-y-leo-carta")!;
    const pago = await pagos.repo.crearPago(evento.slug, regalo("panales"), { nombre: "Ana", monto: 5, proveedor: "paypal", lang: "es" });
    const referencia = `sim_${pago.id}`; await pagos.repo.asignarReferenciaPago(pago.id, referencia);
    const cuerpo = JSON.stringify({ tipo: "pagado", pagoId: pago.id, referencia, monto: 5, moneda: "USD", idEvento: "mismo-evento" });
    const eventoVerificado = await pasarelaSimulada.verificarWebhook({ cuerpo, encabezados: new Headers({ [ENCABEZADO_FIRMA_SIMULADA]: firmarEventoSimulado(cuerpo) }), url: new URL("http://local") });
    await Promise.all([procesarEvento(pagos.repo, pasarelaSimulada, eventoVerificado!), procesarEvento(pagos.repo, pasarelaSimulada, eventoVerificado!)]);
    expect((await pagos.repo.listarRegalos(evento.slug, evento.regalos)).find(g => g.id === "panales")?.aportado).toBe(5);

    const cancelado = await pagos.repo.crearPago(evento.slug, regalo("coche"), { nombre: "Leo", monto: 5, proveedor: "paypal", lang: "es" });
    await pagos.repo.cerrarPago(cancelado.id, "cancelled");
    await expect(pagos.repo.confirmarPago(cancelado.id, { monto: 5, moneda: "USD" })).rejects.toThrow();
    expect((await pagos.repo.obtenerPago(cancelado.id))?.status).toBe("cancelled");
  });
});
