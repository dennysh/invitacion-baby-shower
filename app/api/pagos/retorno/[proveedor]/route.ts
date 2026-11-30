import { manejarRetorno } from "@/lib/pagos/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{proveedor:string}> }) {
 return manejarRetorno(request,(await context.params).proveedor);
}
