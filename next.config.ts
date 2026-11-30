import type { NextConfig } from "next";
import { cabecerasSeguridad } from "./lib/cabeceras-seguridad";

// También falla antes de que next start abra el servidor (instrumentation cubre otros runtimes).
if (process.env.DATA_BACKEND === "supabase" && (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY)) {
  throw new Error("DATA_BACKEND=supabase requiere SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el servidor");
}
if (process.env.DATA_BACKEND && !["memoria", "supabase"].includes(process.env.DATA_BACKEND)) {
  throw new Error("DATA_BACKEND debe ser memoria o supabase");
}
const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: { unoptimized: true },
  async headers() {
    return [{ source: "/:path*", headers: Object.entries(cabecerasSeguridad).map(([key, value]) => ({ key, value })) }];
  },
};
export default nextConfig;
