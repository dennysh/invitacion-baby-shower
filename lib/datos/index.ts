import "server-only";
import { crearRepositorioMemoria } from "./memoria";
import { crearRepositorioSupabase } from "./supabase";
import type { Repositorio } from "./tipos";
export function modoDemo() { return !process.env.DATA_BACKEND || process.env.DATA_BACKEND === "memoria"; }
export function validarBackend() {
 const backend=process.env.DATA_BACKEND;
 if(backend && backend!=="memoria" && backend!=="supabase") throw new Error("DATA_BACKEND debe ser memoria o supabase");
 if(backend==="supabase" && (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY)) throw new Error("DATA_BACKEND=supabase requiere SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el servidor");
}
const estado = globalThis as typeof globalThis & { __eventosRepositorio?: Repositorio };
export function obtenerRepositorio(): Repositorio {
 validarBackend();
 return estado.__eventosRepositorio ??= modoDemo() ? crearRepositorioMemoria() : crearRepositorioSupabase(process.env.SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!);
}
