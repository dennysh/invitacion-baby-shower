import { manejarMuro } from "@/lib/datos/http-social";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, context: {params: Promise<{slug:string}>}) {
 return manejarMuro((await context.params).slug);
}
