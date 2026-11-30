import { manejarAccionSimulada } from "@/lib/pagos/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request, context: { params: Promise<{id:string}> }) {
 return manejarAccionSimulada(request,(await context.params).id);
}
