import { manejarPeticion } from "@/lib/datos/http";
export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{slug:string;id?:string}> }) {
 return manejarPeticion(request,await context.params,"consultar");
}
