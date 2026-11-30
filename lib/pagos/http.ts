import "server-only";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { buscarEvento } from "@/lib/eventos";
import { obtenerRepositorio } from "@/lib/datos";
import { esquemaCrearPago } from "@/lib/datos/validacion";
import { ErrorDatos } from "@/lib/datos/tipos";
import { modoSimulada, pasarelaDeMetodo, pasarelaDeWebhook, proveedoresDisponibles } from "./config";
import { ENCABEZADO_FIRMA_SIMULADA, firmarEventoSimulado, pasarelaSimulada } from "./simulada";
import { procesarEvento, UUID } from "./procesar";
import { ErrorFirma } from "./tipos";

const responder = (body: unknown, status = 200, extra: Record<string, string> = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store", ...extra } });
const LIMITE_CUERPO = 4096, LIMITE_WEBHOOK = 65_536;
class CuerpoExcesivo extends Error {}
async function leerCuerpo(request: Request, limite: number): Promise<string> {
  const lector = request.body?.getReader();
  if (!lector) return "";
  const partes: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await lector.read();
      if (done) break;
      total += value.byteLength;
      if (total > limite) { await lector.cancel(); throw new CuerpoExcesivo(); }
      partes.push(value);
    }
  } finally { lector.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const parte of partes) { bytes.set(parte, offset); offset += parte.byteLength; }
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
const esquemaAccion = z.object({ accion: z.enum(["pagar", "cancelar"]) }).strict();
/** Los errores salen sin detalles internos; la causa solo se registra como código genérico. */
const registrar = (codigo: string) => console.error(`[pagos] ${codigo}`);

function urlSitio(request: Request) {
  return (process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin).replace(/\/+$/, "");
}

/** Pasarelas disponibles (para que la UI muestre "Próximamente" en las que no lo están). */
export function pasarelasPublicas() {
  try { return proveedoresDisponibles(); } catch { return []; }
}

export async function manejarCrearPago(request: Request, slug: string) {
  let pagoId: string | undefined;
  const repo = (() => { try { return obtenerRepositorio(); } catch { return null; } })();
  try {
    const evento = buscarEvento(slug);
    if (!evento) return responder({ error: "not_found" }, 404);
    if (!repo) return responder({ error: "server_error" }, 500);
    const contenido = await leerCuerpo(request, LIMITE_CUERPO);
    let body: unknown; try { body = JSON.parse(contenido); } catch { return responder({ error: "invalid_input" }, 400); }
    const datos = esquemaCrearPago.safeParse(body);
    if (!datos.success) return responder({ error: "invalid_input" }, 400);
    const { gift_id, nombre, monto, mensaje, proveedor, lang } = datos.data;
    const regalo = evento.regalos.find(g => g.id === gift_id);
    if (!regalo) return responder({ error: "not_available" }, 409);
    const pasarela = pasarelaDeMetodo(proveedor);
    if (!pasarela) return responder({ error: "provider_unavailable" }, 503);
    // Moneda y estado inicial los fija el servidor; los límites de monto los valida el repositorio.
    const pago = await repo.crearPago(evento.slug, regalo, { nombre, monto, mensaje: mensaje || undefined, proveedor, lang });
    pagoId = pago.id;
    const sitio = urlSitio(request);
    const retorno = `${sitio}/api/pagos/retorno/${proveedor}`;
    const creado = await pasarela.crearPago({
      pagoId: pago.id, monto: pago.amount, moneda: pago.currency, descripcion: `${regalo.nombre[lang]} · ${evento.padres}`,
      urlRetorno: `${retorno}?pagoId=${pago.id}`, urlCancelacion: `${retorno}?pagoId=${pago.id}&cancelado=1`,
      urlPasarelaSimulada: modoSimulada() ? `/${lang}/pasarela-simulada/${pago.id}` : undefined,
    });
    if (creado.referencia) await repo.asignarReferenciaPago(pago.id, creado.referencia);
    return responder({ id: pago.id, urlPago: creado.urlPago }, 201);
  } catch (error) {
    if (error instanceof CuerpoExcesivo) return responder({ error: "invalid_input" }, 413);
    if (pagoId && repo) await repo.cerrarPago(pagoId, "failed").catch(() => undefined);
    if (error instanceof ErrorDatos && !pagoId) return responder({ error: "not_available" }, 409);
    registrar(pagoId ? "crear_pasarela_fallo" : "crear_fallo");
    return responder({ error: pagoId ? "provider_error" : "server_error" }, pagoId ? 502 : 500);
  }
}

/** Estado para la página de retorno. Sin datos personales; el id es un UUID no adivinable. */
export async function manejarEstadoPago(id: string) {
  try {
    if (!UUID.test(id)) return responder({ error: "not_found" }, 404);
    const pago = await obtenerRepositorio().obtenerPago(id);
    if (!pago) return responder({ error: "not_found" }, 404);
    return responder({ estado: pago.status, monto: pago.amount, moneda: pago.currency });
  } catch { return responder({ error: "server_error" }, 500); }
}

/** Webhook de pasarela: verifica la firma en servidor y es el único camino hacia `paid`. */
export async function manejarWebhook(request: Request, nombre: string) {
  try {
    const pasarela = pasarelaDeWebhook(nombre);
    if (!pasarela) return responder({ error: "not_found" }, 404);
    const cuerpo = await leerCuerpo(request, LIMITE_WEBHOOK);
    const evento = await pasarela.verificarWebhook({ cuerpo, encabezados: request.headers, url: new URL(request.url) });
    if (!evento) return responder(nombre === "payphone" ? { Response: true, ErrorCode: "000" } : { ok: true, ignorado: true });
    const resultado = await procesarEvento(obtenerRepositorio(), pasarela, evento);
    return responder(nombre === "payphone" ? { Response: true, ErrorCode: "000" } : { ok: true, resultado });
  } catch (error) {
    if (error instanceof CuerpoExcesivo) return responder({ error: "invalid_input" }, 413);
    if (error instanceof ErrorFirma) { registrar("webhook_firma_invalida"); return responder({ error: "invalid_signature" }, 400); }
    if (error instanceof ErrorDatos) { registrar("webhook_rechazado"); return responder({ error: "rejected" }, 422); }
    registrar("webhook_fallo");
    return responder({ error: "server_error" }, 500); // transitorio: la pasarela reintentará
  }
}

/**
 * Retorno del navegador desde la pasarela. NUNCA marca `paid`: solo cierra la ida (cancelación),
 * dispara pasos como la captura de PayPal y redirige a la página que consulta el estado real.
 */
export async function manejarRetorno(request: Request, nombre: string) {
  const url = new URL(request.url);
  const id = url.searchParams.get("pagoId") ?? url.searchParams.get("clientTransactionId") ?? "";
  try {
    if (!UUID.test(id) || (nombre !== "paypal" && nombre !== "payphone")) return responder({ error: "not_found" }, 404);
    const repo = obtenerRepositorio();
    const pago = await repo.obtenerPago(id);
    if (!pago || pago.provider !== nombre) return responder({ error: "not_found" }, 404);
    if (url.searchParams.get("cancelado") === "1") await repo.cerrarPago(pago.id, "cancelled");
    else if (pago.status === "pending" && (pago.provider_ref || nombre === "payphone")) {
      const pasarela = pasarelaDeMetodo(pago.provider);
      try { await pasarela?.alRetornar?.(nombre === "payphone" ? url.searchParams.get("id") ?? "" : pago.provider_ref!, pago.id); } catch { registrar("retorno_paso_fallo"); }
    }
    return new Response(null, { status: 303, headers: { Location: `/${pago.lang}/${pago.event_slug}/pago?id=${pago.id}`, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch { registrar("retorno_fallo"); return responder({ error: "server_error" }, 500); }
}

/**
 * Acción de la página "Pasarela de prueba": construye un evento y lo entrega al MISMO webhook interno,
 * firmado con la clave local derivada (que nunca sale del servidor). Inexistente en producción.
 */
export async function manejarAccionSimulada(request: Request, id: string) {
  try {
    if (!pasarelaSimulada.disponible() || !modoSimulada() || !UUID.test(id)) return responder({ error: "not_found" }, 404);
    const contenido = await leerCuerpo(request, LIMITE_CUERPO);
    let body: unknown; try { body = JSON.parse(contenido); } catch { return responder({ error: "invalid_input" }, 400); }
    const datos = esquemaAccion.safeParse(body);
    if (!datos.success) return responder({ error: "invalid_input" }, 400);
    const { accion } = datos.data;
    const pago = await obtenerRepositorio().obtenerPago(id);
    if (!pago || pago.status !== "pending") return responder({ error: "not_available" }, 409);
    const cuerpo = JSON.stringify({ tipo: accion === "pagar" ? "pagado" : "cancelado", pagoId: pago.id, referencia: pago.provider_ref ?? `sim_${pago.id}`, monto: pago.amount, moneda: pago.currency, idEvento: `sim_evt_${randomUUID()}` });
    const interno = new Request(new URL("/api/pagos/webhook/simulada", request.url), { method: "POST", headers: { "content-type": "application/json", [ENCABEZADO_FIRMA_SIMULADA]: firmarEventoSimulado(cuerpo) }, body: cuerpo });
    const respuesta = await manejarWebhook(interno, "simulada");
    return responder({ ok: respuesta.ok }, respuesta.ok ? 200 : 500);
  } catch (error) { if (error instanceof CuerpoExcesivo) return responder({ error: "invalid_input" }, 413); registrar("simulada_fallo"); return responder({ error: "server_error" }, 500); }
}
