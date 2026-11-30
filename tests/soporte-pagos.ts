import { vi } from "vitest";
import type { Repositorio } from "@/lib/datos/tipos";

export const pagos: { repo: Repositorio | undefined } = { repo: undefined };
vi.mock("server-only", () => ({}));
vi.mock("@/lib/datos", async (original) => ({ ...(await original<typeof import("@/lib/datos")>()), obtenerRepositorio: () => {
  if (!pagos.repo) throw new Error("Repositorio de prueba no preparado");
  return pagos.repo;
} }));

