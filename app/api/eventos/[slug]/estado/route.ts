import { manejarEstado } from "@/lib/datos/revelacion";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, {params}: {params:Promise<{slug:string}>}) { return manejarEstado((await params).slug); }
