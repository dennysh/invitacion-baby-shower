import "server-only";
import { ErrorFirma, ErrorPasarela, type EstadoPasarela, type EventoPago, type Pasarela } from "./tipos";

/**
 * PayPal REST (Orders v2 + Webhooks), redirección al checkout alojado: sin SDK ni JS de PayPal en el cliente.
 * Documentación oficial que sigue este archivo (developer.paypal.com):
 *  - Orders v2 · "Create order" (POST /v2/checkout/orders, payment_source.paypal.experience_context, enlace
 *    `payer-action`/`approve`) y "Capture payment for order" (POST /v2/checkout/orders/{id}/capture).
 *  - Webhooks · "Verify webhook signature" (POST /v1/notifications/verify-webhook-signature con las cabeceras
 *    PAYPAL-TRANSMISSION-ID/-TIME/-SIG, PAYPAL-CERT-URL, PAYPAL-AUTH-ALGO y el WEBHOOK_ID). La firma la valida
 *    PayPal; aquí solo se exige verification_status === "SUCCESS".
 *  - Eventos usados: PAYMENT.CAPTURE.COMPLETED (paga), PAYMENT.CAPTURE.DENIED (falla).
 * POR CONFIRMAR CON SANDBOX: (1) que verify-webhook-signature acepte el cuerpo re-serializado sin diferencias;
 * (2) la forma exacta de `resource.supplementary_data.related_ids.order_id` y `custom_id` en el evento;
 * (3) el enlace de aprobación (`payer-action` vs `approve`) en la cuenta real.
 * Variables de servidor: PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_WEBHOOK_ID, PAYPAL_ENV (sandbox|live).
 */
const config = () => {
  const id = process.env.PAYPAL_CLIENT_ID, secreto = process.env.PAYPAL_CLIENT_SECRET, webhook = process.env.PAYPAL_WEBHOOK_ID;
  if (!id || !secreto || !webhook) return null;
  return { id, secreto, webhook, base: process.env.PAYPAL_ENV === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com" };
};
const disponible = () => config() !== null;

async function llamar(ruta: string, init: RequestInit & { token?: string; idempotencia?: string } = {}): Promise<Record<string, unknown>> {
  const c = config();
  if (!c) throw new ErrorPasarela("PayPal no está configurado");
  const { token, idempotencia, ...resto } = init;
  const encabezados: Record<string, string> = { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } : {}) };
  if (idempotencia) encabezados["PayPal-Request-Id"] = idempotencia;
  let respuesta: Response;
  try { respuesta = await fetch(`${c.base}${ruta}`, { ...resto, headers: { ...encabezados, ...(resto.headers as Record<string, string> | undefined) }, signal: AbortSignal.timeout(10_000), cache: "no-store" }); }
  catch { throw new ErrorPasarela("PayPal no respondió"); }
  const cuerpo = await respuesta.json().catch(() => ({})) as Record<string, unknown>;
  if (!respuesta.ok) throw Object.assign(new ErrorPasarela("PayPal rechazó la solicitud"), { estado: respuesta.status, nombre: typeof cuerpo.name === "string" ? cuerpo.name : undefined });
  return cuerpo;
}

async function tokenAcceso(): Promise<string> {
  const c = config()!;
  const r = await llamar("/v1/oauth2/token", { method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${c.id}:${c.secreto}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" });
  if (typeof r.access_token !== "string") throw new ErrorPasarela("PayPal no entregó acceso");
  return r.access_token;
}

const aTexto = (v: unknown) => typeof v === "string" ? v : undefined;
const objeto = (v: unknown): Record<string, unknown> => v && typeof v === "object" ? v as Record<string, unknown> : {};

export const pasarelaPaypal: Pasarela = {
  nombre: "paypal",
  disponible,
  async crearPago(s) {
    const token = await tokenAcceso();
    const orden = await llamar("/v2/checkout/orders", {
      method: "POST", token, idempotencia: s.pagoId,
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [{ reference_id: s.pagoId, custom_id: s.pagoId, description: s.descripcion.slice(0, 127), amount: { currency_code: s.moneda, value: s.monto.toFixed(2) } }],
        payment_source: { paypal: { experience_context: { return_url: s.urlRetorno, cancel_url: s.urlCancelacion, user_action: "PAY_NOW", shipping_preference: "NO_SHIPPING" } } },
      }),
    });
    const enlaces = Array.isArray(orden.links) ? orden.links.map(objeto) : [];
    const aprobar = enlaces.find(l => l.rel === "payer-action") ?? enlaces.find(l => l.rel === "approve");
    const url = aTexto(aprobar?.href);
    if (typeof orden.id !== "string" || !url || !/^https:\/\/([a-z0-9-]+\.)*paypal\.com\//.test(url)) throw new ErrorPasarela("PayPal devolvió una orden inválida");
    return { referencia: orden.id, urlPago: url };
  },
  async verificarWebhook({ cuerpo, encabezados }) {
    const c = config();
    if (!c) throw new ErrorFirma("PayPal no está configurado");
    const h = (n: string) => encabezados.get(n);
    const [algoritmo, cert, id, firma, hora] = [h("paypal-auth-algo"), h("paypal-cert-url"), h("paypal-transmission-id"), h("paypal-transmission-sig"), h("paypal-transmission-time")];
    if (!algoritmo || !cert || !id || !firma || !hora) throw new ErrorFirma("Faltan cabeceras de firma");
    let evento: Record<string, unknown>;
    try { evento = JSON.parse(cuerpo); } catch { throw new ErrorFirma("Cuerpo inválido"); }
    let veredicto: Record<string, unknown>;
    try {
      veredicto = await llamar("/v1/notifications/verify-webhook-signature", { method: "POST", token: await tokenAcceso(), body: JSON.stringify({ auth_algo: algoritmo, cert_url: cert, transmission_id: id, transmission_sig: firma, transmission_time: hora, webhook_id: c.webhook, webhook_event: evento }) });
    } catch (error) {
      // 4xx de PayPal = datos de firma rechazados; el resto (red, 5xx) es transitorio y debe reintentarse.
      const estado = (error as { estado?: number }).estado;
      if (estado && estado >= 400 && estado < 500 && estado !== 401 && estado !== 429) throw new ErrorFirma("Firma rechazada");
      throw error;
    }
    if (veredicto.verification_status !== "SUCCESS") throw new ErrorFirma("Firma inválida");
    const tipoPayPal = aTexto(evento.event_type), idEvento = aTexto(evento.id);
    if (!idEvento) throw new ErrorFirma("Evento sin id");
    const tipo = tipoPayPal === "PAYMENT.CAPTURE.COMPLETED" ? "pagado" : tipoPayPal === "PAYMENT.CAPTURE.DENIED" ? "fallido" : null;
    if (!tipo) return null;
    const recurso = objeto(evento.resource), importe = objeto(recurso.amount), ids = objeto(objeto(recurso.supplementary_data).related_ids);
    const resultado: EventoPago = { tipo, idEvento };
    const pagoId = aTexto(recurso.custom_id), orden = aTexto(ids.order_id), valor = Number(aTexto(importe.value));
    if (pagoId) resultado.pagoId = pagoId;
    if (orden) resultado.referencia = orden;
    if (Number.isFinite(valor)) resultado.monto = valor;
    if (aTexto(importe.currency_code)) resultado.moneda = aTexto(importe.currency_code);
    // Un capture COMPLETED sin estado COMPLETED no debe pagar.
    if (tipo === "pagado" && recurso.status !== "COMPLETED") return null;
    return resultado;
  },
  async consultarEstado(referencia) {
    const orden = await llamar(`/v2/checkout/orders/${encodeURIComponent(referencia)}`, { token: await tokenAcceso() });
    const mapa: Record<string, EstadoPasarela> = { COMPLETED: "aprobado", APPROVED: "pendiente", CREATED: "pendiente", PAYER_ACTION_REQUIRED: "pendiente", SAVED: "pendiente", VOIDED: "cancelado" };
    return mapa[aTexto(orden.status) ?? ""] ?? "pendiente";
  },
  /** Tras aprobar, el comercio debe capturar la orden. No marca el pago: eso solo lo hace el webhook. */
  async alRetornar(referencia, pagoId) {
    try { await llamar(`/v2/checkout/orders/${encodeURIComponent(referencia)}/capture`, { method: "POST", token: await tokenAcceso(), idempotencia: `captura-${pagoId}`, body: "{}" }); }
    catch (error) {
      // Si ya estaba capturada o el pagador aún no aprobó, el webhook y el sondeo resolverán el estado final.
      if ((error as { estado?: number }).estado === 422 || (error as { estado?: number }).estado === 404) return;
      throw error;
    }
  },
};
