import "server-only";
import { z } from "zod";
export const esquemaRsvp = z.object({nombre:z.string().trim().min(2).max(80),asiste:z.boolean(),acompanantes:z.number().int().min(0).max(10),mensaje:z.string().trim().max(280).optional(),website:z.string().max(0).optional()}).strict().refine(v => v.asiste || v.acompanantes === 0);
export const esquemaReserva = z.object({nombre:z.string().trim().min(2).max(80)}).strict();
export const esquemaToken = z.object({token:z.string().regex(/^[a-f0-9]{64}$/)}).strict();

export const esquemaEnviado = esquemaToken.extend({lang:z.enum(["es","en"]).default("es")}).strict();
export const esquemaVoto = z.object({guess:z.enum(["nino","nina"]),deviceId:z.string().min(16).max(64).regex(/^[A-Za-z0-9_-]+$/)}).strict();
export const esquemaMensaje = z.string().trim().min(1).max(280).refine(texto => !/[<>]/.test(texto));
/** Cuerpo de "crear pago": moneda y estado los fija el servidor; los campos extra se rechazan. */
export const esquemaCrearPago = z.object({
 gift_id:z.string().regex(/^[a-z0-9-]+$/).max(64),
 nombre:z.string().trim().min(2).max(80),
 monto:z.number().finite().positive().max(2000).refine(v => Math.round(v*100)/100 === v),
 mensaje:z.string().trim().max(280).refine(texto => !/[<>]/.test(texto)).optional(),
 proveedor:z.enum(["paypal","payphone"]),
 lang:z.enum(["es","en"]).default("es"),
 website:z.string().max(0).optional(),
}).strict();
