import { manejarCrearPago } from "@/lib/pagos/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request, context: { params: Promise<{slug:string}> }) {
 return manejarCrearPago(request,(await context.params).slug);
}
