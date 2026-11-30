// soporte-pagos va primero: su vi.mock de "@/lib/datos" debe estar registrado antes de que http.ts lo importe.
import { pagos } from "./soporte-pagos";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { manejarRetorno, manejarWebhook } from "@/lib/pagos/http";
import { CARTA, regalo } from "./soporte-regalos";

const SECRETO = "secreto-webhook-de-prueba";
const WEBHOOK = `http://localhost/api/pagos/webhook/payphone?token=${SECRETO}`;
const retorno = (pagoId: string, id = "4242") => new Request(`http://localhost/api/pagos/retorno/payphone?pagoId=${pagoId}&id=${id}&clientTxId=${pagoId}`);
const repo = () => pagos.repo!;

/** Consulta a Confirm: PayPhone responde según el estado indicado. */
const confirmacion = (datos: Record<string, unknown>) => vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() => Promise.resolve(Response.json(datos)));
const aprobado = (pagoId: string) => ({ clientTransactionId: pagoId, transactionStatus: "Approved", statusCode: 3, amount: 500, currency: "USD" });

async function pagoPayphone() {
  return repo().crearPago(CARTA, regalo("panales"), { nombre: "Ana", monto: 5, proveedor: "payphone", lang: "es" });
}

const entorno = { ...process.env };
beforeEach(() => {
  process.env.PAYMENTS_PROVIDER = "";
  process.env.PAYPHONE_TOKEN = "token-de-prueba";
  process.env.PAYPHONE_WEBHOOK_TOKEN = SECRETO;
  pagos.repo = crearRepositorioMemoria();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const clave of Object.keys(process.env)) if (!(clave in entorno)) delete process.env[clave];
  Object.assign(process.env, entorno);
});

describe("L1 · PayPhone: el retorno del navegador consulta a PayPhone y nunca paga por sí solo", () => {
  it("el retorno llama a Confirm con id y clientTxId, pero el pago sigue pending aunque PayPhone diga Aprobado", async () => {
    const pago = await pagoPayphone();
    const fetchMock = confirmacion(aprobado(pago.id));
    vi.stubGlobal("fetch", fetchMock);

    const respuesta = await manejarRetorno(retorno(pago.id), "payphone");

    expect(respuesta.status).toBe(303);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/button\/V2\/Confirm$/);
    expect(JSON.parse(String(init?.body))).toEqual({ id: 4242, clientTxId: pago.id });
    const guardado = await repo().obtenerPago(pago.id);
    expect(guardado?.status).toBe("pending");
    expect(guardado?.provider_ref).toBeNull();
    expect(await repo().listarMuro(CARTA)).not.toContainEqual(expect.objectContaining({ nombre: "Ana" }));
  });

  it("si Confirm falla durante el retorno, la respuesta es igual y el pago sigue pending", async () => {
    const pago = await pagoPayphone();
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(Response.json({}, { status: 500 }))));

    const respuesta = await manejarRetorno(retorno(pago.id), "payphone");

    expect(respuesta.status).toBe(303);
    expect((await repo().obtenerPago(pago.id))?.status).toBe("pending");
  });

  it("un retorno con id no numérico no llama a PayPhone y no paga", async () => {
    const pago = await pagoPayphone();
    const fetchMock = vi.fn(() => Promise.resolve(Response.json(aprobado(pago.id))));
    vi.stubGlobal("fetch", fetchMock);

    const respuesta = await manejarRetorno(retorno(pago.id, "no-numero"), "payphone");

    expect(respuesta.status).toBe(303);
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await repo().obtenerPago(pago.id))?.status).toBe("pending");
  });
});

describe("L1 · PayPhone: notificación externa con claves TransactionId/ClientTransactionId y acuse", () => {
  it("confirma una vez, responde el acuse {Response:true,ErrorCode:'000'} y no duplica la contribución", async () => {
    const pago = await pagoPayphone();
    const fetchMock = confirmacion({ ...aprobado(pago.id) });
    vi.stubGlobal("fetch", fetchMock);
    const cuerpo = JSON.stringify({ TransactionId: 9001, ClientTransactionId: pago.id });

    for (let intento = 0; intento < 2; intento++) {
      const respuesta = await manejarWebhook(new Request(WEBHOOK, { method: "POST", body: cuerpo }), "payphone");
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({ Response: true, ErrorCode: "000" });
    }

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ id: 9001, clientTxId: pago.id });
    const guardado = await repo().obtenerPago(pago.id);
    expect(guardado?.status).toBe("paid");
    expect(guardado?.provider_ref).toBe("9001");
    const producto = (await repo().listarRegalos(CARTA, [regalo("panales")]))[0];
    expect(producto.aportado).toBe(5);
  });

  it("un estado Pendiente de PayPhone responde el acuse y no cambia el pago", async () => {
    const pago = await pagoPayphone();
    vi.stubGlobal("fetch", confirmacion({ clientTransactionId: pago.id, transactionStatus: "Pending", statusCode: 1, amount: 500, currency: "USD" }));

    const respuesta = await manejarWebhook(new Request(WEBHOOK, { method: "POST", body: JSON.stringify({ TransactionId: 9002, ClientTransactionId: pago.id }) }), "payphone");

    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({ Response: true, ErrorCode: "000" });
    expect((await repo().obtenerPago(pago.id))?.status).toBe("pending");
  });

  it("sin token correcto o sin identificadores, responde 400 sin consultar a PayPhone y sin acuse", async () => {
    const pago = await pagoPayphone();
    const fetchMock = confirmacion(aprobado(pago.id));
    vi.stubGlobal("fetch", fetchMock);
    const cuerpo = JSON.stringify({ TransactionId: 9003, ClientTransactionId: pago.id });

    const sinToken = await manejarWebhook(new Request("http://localhost/api/pagos/webhook/payphone", { method: "POST", body: cuerpo }), "payphone");
    const tokenFalso = await manejarWebhook(new Request("http://localhost/api/pagos/webhook/payphone?token=otro", { method: "POST", body: cuerpo }), "payphone");
    const sinIdentificador = await manejarWebhook(new Request(WEBHOOK, { method: "POST", body: JSON.stringify({ ClientTransactionId: pago.id }) }), "payphone");

    for (const respuesta of [sinToken, tokenFalso, sinIdentificador]) {
      expect(respuesta.status).toBe(400);
      expect(await respuesta.json()).toEqual({ error: "invalid_signature" });
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await repo().obtenerPago(pago.id))?.status).toBe("pending");
  });
});
