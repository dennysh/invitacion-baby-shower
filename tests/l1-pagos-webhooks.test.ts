// soporte-pagos va primero: su vi.mock de "@/lib/datos" debe estar registrado antes de que http.ts lo importe.
import { pagos } from "./soporte-pagos";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { buscarEvento } from "@/lib/eventos";
import { manejarRetorno, manejarWebhook } from "@/lib/pagos/http";
import { firmarEventoSimulado, ENCABEZADO_FIRMA_SIMULADA } from "@/lib/pagos/simulada";
import { pasarelaPaypal } from "@/lib/pagos/paypal";
import { pasarelaPayphone } from "@/lib/pagos/payphone";
import { pasarelaSimulada } from "@/lib/pagos/simulada";
import { procesarEvento } from "@/lib/pagos/procesar";
import { iguales } from "@/lib/pagos/firma";
import { regalo } from "./soporte-regalos";

describe("L1 · solo los webhooks verificados confirman pagos", () => {
  beforeEach(() => { pagos.repo = crearRepositorioMemoria(); process.env.PAYMENTS_PROVIDER = "simulada"; vi.stubEnv("NODE_ENV", "test"); });
  async function crear() {
    const evento = buscarEvento("ana-y-leo-carta")!;
    const pago = await pagos.repo!.crearPago(evento.slug, regalo("panales"), { nombre: "Ana", monto: 5, proveedor: "paypal", lang: "es" });
    await pagos.repo!.asignarReferenciaPago(pago.id, `sim_${pago.id}`);
    return pago;
  }
  it("retorno del navegador y cuerpo manipulado no pagan", async () => {
    const pago = await crear();
    await manejarRetorno(new Request(`http://localhost/api/pagos/retorno/paypal?pagoId=${pago.id}`), "paypal");
    const cuerpo = JSON.stringify({ tipo: "pagado", pagoId: pago.id, referencia: pago.provider_ref, monto: 5, moneda: "USD", idEvento: "e1" });
    const respuesta = await manejarWebhook(new Request("http://localhost/api/pagos/webhook/simulada", { method: "POST", body: cuerpo }), "simulada");
    expect(respuesta.status).toBe(400);
    expect((await pagos.repo!.obtenerPago(pago.id))?.status).toBe("pending");
  });
  it("firma simulada válida procesa; falsa, ausente y de otro cuerpo rechazan", async () => {
    const pago = await crear();
    const cuerpo = JSON.stringify({ tipo: "pagado", pagoId: pago.id, referencia: pago.provider_ref, monto: 5, moneda: "USD", idEvento: "e1" });
    for (const firma of ["", firmarEventoSimulado(cuerpo + " "), firmarEventoSimulado(cuerpo).slice(1)]) {
      const r = await manejarWebhook(new Request("http://localhost/api/pagos/webhook/simulada", { method: "POST", headers: { [ENCABEZADO_FIRMA_SIMULADA]: firma }, body: cuerpo }), "simulada");
      expect(r.status).toBe(400);
    }
    const evento = await pasarelaSimulada.verificarWebhook({ cuerpo, encabezados: new Headers({ [ENCABEZADO_FIRMA_SIMULADA]: firmarEventoSimulado(cuerpo) }), url: new URL("http://localhost") });
    expect(evento).not.toBeNull();
    await procesarEvento(pagos.repo!, pasarelaSimulada, evento!);
    expect((await pagos.repo!.obtenerPago(pago.id))?.status).toBe("paid");
  });
  it("PayPal verifica por fetch inyectado y rechaza una verificación negativa", async () => {
    process.env.PAYMENTS_PROVIDER = ""; process.env.PAYPAL_CLIENT_ID = "inventado"; process.env.PAYPAL_CLIENT_SECRET = "secreto-inventado"; process.env.PAYPAL_WEBHOOK_ID = "webhook-inventado";
    const cuerpo = JSON.stringify({ id: "evt1", event_type: "PAYMENT.CAPTURE.COMPLETED", resource: { status: "COMPLETED", custom_id: "pago", amount: { value: "5.00", currency_code: "USD" } } });
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ access_token: "token" })).mockResolvedValueOnce(Response.json({ verification_status: "SUCCESS" }));
    vi.stubGlobal("fetch", fetchMock);
    const headers = new Headers({ "paypal-auth-algo": "SHA256withRSA", "paypal-cert-url": "https://api.paypal.com/cert", "paypal-transmission-id": "id", "paypal-transmission-sig": "firma", "paypal-transmission-time": "ahora" });
    expect(await pasarelaPaypal.verificarWebhook({ cuerpo, encabezados: headers, url: new URL("http://local") })).toMatchObject({ tipo: "pagado", pagoId: "pago" });
    fetchMock.mockResolvedValueOnce(Response.json({ access_token: "token" })).mockResolvedValueOnce(Response.json({ verification_status: "FAILURE" }));
    await expect(pasarelaPaypal.verificarWebhook({ cuerpo, encabezados: headers, url: new URL("http://local") })).rejects.toThrow();
    vi.unstubAllGlobals();
  });
  it("PayPhone consulta Confirmación al servidor y valida secreto y transacción", async () => {
    process.env.PAYMENTS_PROVIDER = ""; process.env.PAYPHONE_TOKEN = "token-inventado"; process.env.PAYPHONE_WEBHOOK_TOKEN = "secreto-inventado";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ clientTransactionId: "p1", transactionStatus: "Approved", amount: 500, currency: "USD" })));
    const r = await pasarelaPayphone.verificarWebhook({ cuerpo: JSON.stringify({ id: 1, clientTransactionId: "p1" }), encabezados: new Headers(), url: new URL("http://local/?token=secreto-inventado") });
    expect(r).toMatchObject({ tipo: "pagado", monto: 5 });
    await expect(pasarelaPayphone.verificarWebhook({ cuerpo: "{}", encabezados: new Headers(), url: new URL("http://local/?token=x") })).rejects.toThrow();
    expect(iguales("x", "una-cadena-de-otra-longitud")).toBe(false);
    vi.unstubAllGlobals();
  });
});
