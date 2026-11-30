import "server-only";
import { iguales } from "./firma";
import { ErrorFirma, ErrorPasarela, type EstadoPasarela, type Pasarela } from "./tipos";

/**
 * PayPhone (Ecuador), "Botón de pagos / Cajita" por redirección (sin SDK en el cliente).
 * Documentación oficial que sigue este archivo (docs.payphone.app, API "Botón de pago"):
 *  - Preparar la transacción: POST {base}/api/button/Prepare (Bearer token) con montos en CENTAVOS
 *    (amount = amountWithoutTax + amountWithTax + tax + service + tip), clientTransactionId, responseUrl,
 *    cancellationUrl y currency; responde { paymentId, payWithCard, payWithPayPhone } (URL de pago).
 *  - Confirmar la transacción: POST {base}/api/button/V2/Confirm { id, clientTxId } (Bearer token); responde
 *    transactionStatus/statusCode (3 = Approved, 2 = Canceled), amount en centavos y clientTransactionId.
 * Autenticidad = consulta directa a PayPhone con token de servidor + token propio en la URL del webhook.
 * https://docs.payphone.app/notificacion-externa: POST TransactionId/ClientTransactionId;
 * acuse {Response:true,ErrorCode:"000"}. No documenta una firma criptográfica.
 * https://docs.payphone.app/boton-de-pago: Confirm dentro de cinco minutos, también desde el retorno.
 * El retorno solo ejecuta Confirm; nunca procesa un evento ni marca paid localmente.
 * Por confirmar en sandbox: firma/autenticación adicional ofrecida por PayPhone, autorización del
 * webhook y aceptación del token en URL, reintentos de Confirm y relación paymentId/TransactionId.
 * Variables de servidor: PAYPHONE_TOKEN, PAYPHONE_STORE_ID (opcional), PAYPHONE_WEBHOOK_TOKEN.
 */
const BASE = "https://pay.payphonetodoesposible.com";
const config = () => {
  const token = process.env.PAYPHONE_TOKEN, secretoWebhook = process.env.PAYPHONE_WEBHOOK_TOKEN;
  return token && secretoWebhook ? { token, secretoWebhook, tienda: process.env.PAYPHONE_STORE_ID } : null;
};
const disponible = () => config() !== null;
const objeto = (v: unknown): Record<string, unknown> => v && typeof v === "object" ? v as Record<string, unknown> : {};

async function llamar(ruta: string, cuerpo: unknown): Promise<Record<string, unknown>> {
  const c = config();
  if (!c) throw new ErrorPasarela("PayPhone no está configurado");
  let respuesta: Response;
  try {
    respuesta = await fetch(`${BASE}${ruta}`, { method: "POST", headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(10_000), cache: "no-store" });
  } catch { throw new ErrorPasarela("PayPhone no respondió"); }
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw Object.assign(new ErrorPasarela("PayPhone rechazó la solicitud"), { estado: respuesta.status });
  return objeto(datos);
}

const centavos = (monto: number) => Math.round(monto * 100);
const mapaEstado = (datos: Record<string, unknown>): EstadoPasarela => {
  const estado = String(datos.transactionStatus ?? "").toLowerCase(), codigo = Number(datos.statusCode);
  if (estado === "approved" || codigo === 3) return "aprobado";
  if (estado === "canceled" || estado === "cancelled" || codigo === 2) return "cancelado";
  if (estado === "rejected" || estado === "declined") return "rechazado";
  return "pendiente";
};

export const pasarelaPayphone: Pasarela = {
  nombre: "payphone",
  disponible,
  async crearPago(s) {
    const c = config();
    if (!c) throw new ErrorPasarela("PayPhone no está configurado");
    const total = centavos(s.monto);
    const datos = await llamar("/api/button/Prepare", {
      amount: total, amountWithoutTax: total, amountWithTax: 0, tax: 0, service: 0, tip: 0, currency: s.moneda,
      clientTransactionId: s.pagoId, reference: s.descripcion.slice(0, 100), responseUrl: s.urlRetorno, cancellationUrl: s.urlCancelacion,
      ...(c.tienda ? { storeId: c.tienda } : {}),
    });
    const url = typeof datos.payWithCard === "string" ? datos.payWithCard : typeof datos.payWithPayPhone === "string" ? datos.payWithPayPhone : undefined;
    const referencia = datos.paymentId !== undefined ? String(datos.paymentId) : undefined;
    if (!referencia || !url || !/^https:\/\/([a-z0-9-]+\.)*(payphonetodoesposible\.com|payphone\.app)\//.test(url)) throw new ErrorPasarela("PayPhone devolvió una transacción inválida");
    // paymentId de Prepare identifica la preparación, no la transacción bancaria.
    // provider_ref se asigna una sola vez al TransactionId del webhook verificado.
    return { urlPago: url };
  },
  async alRetornar(referencia, pagoId) {
    const id = Number(referencia);
    if (!Number.isSafeInteger(id) || id <= 0) throw new ErrorPasarela("Retorno inválido");
    await llamar("/api/button/V2/Confirm", { id, clientTxId: pagoId });
  },
  async verificarWebhook({ cuerpo, url }) {
    const c = config();
    if (!c || !iguales(url.searchParams.get("token") ?? "", c.secretoWebhook)) throw new ErrorFirma("Notificación no autorizada");
    let aviso: Record<string, unknown>;
    try { aviso = objeto(JSON.parse(cuerpo)); } catch { throw new ErrorFirma("Cuerpo inválido"); }
    const id = Number(aviso.TransactionId ?? aviso.transactionId ?? aviso.id), pagoId = aviso.ClientTransactionId ?? aviso.clientTransactionId ?? aviso.clientTxId;
    if (!Number.isSafeInteger(id) || id <= 0 || typeof pagoId !== "string" || pagoId.length > 50) throw new ErrorFirma("Notificación inválida");
    // Autoridad: lo que PayPhone confirma a nuestro servidor, no lo que dice la notificación.
    const confirmacion = await llamar("/api/button/V2/Confirm", { id, clientTxId: pagoId });
    if (confirmacion.clientTransactionId !== undefined && confirmacion.clientTransactionId !== pagoId) throw new ErrorFirma("Transacción no coincide");
    const estado = mapaEstado(confirmacion);
    if (estado === "pendiente") return null;
    const monto = Number(confirmacion.amount);
    return {
      tipo: estado === "aprobado" ? "pagado" : estado === "cancelado" ? "cancelado" : "fallido",
      pagoId, idEvento: `payphone-${id}`, referencia: String(id),
      ...(Number.isFinite(monto) ? { monto: monto / 100 } : {}),
      moneda: typeof confirmacion.currency === "string" ? confirmacion.currency : "USD",
    };
  },
};
