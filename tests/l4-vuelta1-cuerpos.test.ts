// soporte-pagos va primero: su vi.mock de "@/lib/datos" debe estar registrado antes de que http.ts lo importe.
import { pagos } from "./soporte-pagos";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { manejarAccionSimulada, manejarCrearPago, manejarWebhook } from "@/lib/pagos/http";
import { ENCABEZADO_FIRMA_SIMULADA, firmarEventoSimulado } from "@/lib/pagos/simulada";
import { CARTA, regalo } from "./soporte-regalos";

const repo = () => pagos.repo!;
const base = { gift_id: "aporte", nombre: "Ana", monto: 5, proveedor: "paypal", lang: "es" };
const bytes = (texto: string) => new TextEncoder().encode(texto).byteLength;

const solicitudCrear = (cuerpo: string) =>
  new Request(`http://localhost/api/eventos/${CARTA}/pagos`, { method: "POST", headers: { "content-type": "application/json" }, body: cuerpo });
const solicitudWebhook = (cuerpo: string, firma?: string) =>
  new Request("http://localhost/api/pagos/webhook/simulada", { method: "POST", headers: firma ? { [ENCABEZADO_FIRMA_SIMULADA]: firma } : {}, body: cuerpo });
const solicitudAccion = (cuerpo: string) => new Request("http://localhost/api/pagos/simulada/accion", { method: "POST", body: cuerpo });

async function pagoPendiente() {
  return repo().crearPago(CARTA, regalo("aporte"), { nombre: "Ana", monto: 5, proveedor: "paypal", lang: "es" });
}

const entorno = { ...process.env };
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "test");
  process.env.PAYMENTS_PROVIDER = "simulada";
  pagos.repo = crearRepositorioMemoria();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  for (const clave of Object.keys(process.env)) if (!(clave in entorno)) delete process.env[clave];
  Object.assign(process.env, entorno);
});

describe("L4 · crear pago: el límite de cuerpo cuenta bytes y se aplica antes de validar", () => {
  it("un cuerpo de más de 4 096 bytes se rechaza con 413 y no se crea ningún pago", async () => {
    const crear = vi.spyOn(repo(), "crearPago");

    const respuesta = await manejarCrearPago(solicitudCrear(JSON.stringify({ ...base, mensaje: "x".repeat(5000) })), CARTA);

    expect(respuesta.status).toBe(413);
    expect(crear).not.toHaveBeenCalled();
  });

  it("el límite cuenta bytes: 2 100 'ñ' son 2 100 caracteres pero más de 4 096 bytes", async () => {
    const cuerpo = `{"relleno":"${"ñ".repeat(2100)}"}`;
    expect(cuerpo.length).toBeLessThan(4096);
    expect(bytes(cuerpo)).toBeGreaterThan(4096);

    expect((await manejarCrearPago(solicitudCrear(cuerpo), CARTA)).status).toBe(413);
  });

  it("exactamente 4 096 bytes pasan el límite y se crean; un byte más se rechaza", async () => {
    const sinRelleno = JSON.stringify({ ...base, mensaje: "x".repeat(200) });
    const justo = sinRelleno + " ".repeat(4096 - sinRelleno.length);
    expect(bytes(justo)).toBe(4096);

    expect((await manejarCrearPago(solicitudCrear(justo), CARTA)).status).toBe(201);
    expect((await manejarCrearPago(solicitudCrear(`${justo} `), CARTA)).status).toBe(413);
  });

  it("un campo extra en el cuerpo se rechaza con 400 y no se crea el pago", async () => {
    const crear = vi.spyOn(repo(), "crearPago");

    const respuesta = await manejarCrearPago(solicitudCrear(JSON.stringify({ ...base, moneda: "EUR" })), CARTA);

    expect(respuesta.status).toBe(400);
    expect(crear).not.toHaveBeenCalled();
  });
});

describe("L4 · webhook: límite de 65 536 bytes antes de verificar la firma", () => {
  it("más de 65 536 bytes se rechaza con 413 aunque la firma sea válida, y el pago no cambia", async () => {
    const pago = await pagoPendiente();
    const cuerpo = JSON.stringify({ tipo: "pagado", pagoId: pago.id, monto: 5, moneda: "USD", idEvento: "grande", relleno: "x".repeat(65_600) });

    const respuesta = await manejarWebhook(solicitudWebhook(cuerpo, firmarEventoSimulado(cuerpo)), "simulada");

    expect(respuesta.status).toBe(413);
    expect((await repo().obtenerPago(pago.id))?.status).toBe("pending");
  });

  it("exactamente 65 536 bytes llegan a la verificación: sin firma responde 400, no 413", async () => {
    const respuesta = await manejarWebhook(solicitudWebhook("x".repeat(65_536)), "simulada");

    expect(respuesta.status).toBe(400);
  });
});

describe("L4 · acción de la pasarela de prueba: cuerpo limitado y esquema estricto", () => {
  it("cuerpo gigante → 413; campo extra, acción desconocida o JSON roto → 400; el pago sigue pending", async () => {
    const pago = await pagoPendiente();
    const accion = (cuerpo: string) => manejarAccionSimulada(solicitudAccion(cuerpo), pago.id);

    expect((await accion(JSON.stringify({ accion: "pagar", relleno: "x".repeat(5000) }))).status).toBe(413);
    expect((await accion(JSON.stringify({ accion: "pagar", extra: true }))).status).toBe(400);
    expect((await accion(JSON.stringify({ accion: "reembolsar" }))).status).toBe(400);
    expect((await accion("no es json")).status).toBe(400);

    expect((await repo().obtenerPago(pago.id))?.status).toBe("pending");
  });

  it("'pagar' válido pasa por el webhook interno, deja el pago paid una sola vez y la segunda acción se rechaza", async () => {
    const pago = await pagoPendiente();
    const accion = () => manejarAccionSimulada(solicitudAccion(JSON.stringify({ accion: "pagar" })), pago.id);

    expect((await accion()).status).toBe(200);
    expect((await repo().obtenerPago(pago.id))?.status).toBe("paid");
    expect((await accion()).status).toBe(409);
    expect(await repo().listarMuro(CARTA)).toContainEqual(expect.objectContaining({ nombre: "Ana" }));
  });
});
