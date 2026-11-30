import { manejarEncuesta } from "@/lib/datos/http-social";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request, context: {params: Promise<{slug:string}>}) {
 return manejarEncuesta(request, (await context.params).slug);
}
