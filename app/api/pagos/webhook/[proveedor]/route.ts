// URL del webhook de cada pasarela: POST {SITIO}/api/pagos/webhook/paypal | payphone?token=<PAYPHONE_WEBHOOK_TOKEN> | simulada
import { manejarWebhook } from "@/lib/pagos/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request, context: { params: Promise<{proveedor:string}> }) {
 return manejarWebhook(request,(await context.params).proveedor);
}
