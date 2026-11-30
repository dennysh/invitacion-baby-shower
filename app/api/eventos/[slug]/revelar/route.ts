import { manejarRevelacion } from "@/lib/datos/revelacion";
export async function POST(request: Request, {params}: {params:Promise<{slug:string}>}) { return manejarRevelacion(request,(await params).slug); }
