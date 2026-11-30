import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({ resolve: { alias: { "next/font/local": path.resolve(import.meta.dirname, "lib/pruebas/font-local-stub.ts"), "server-only": path.resolve(import.meta.dirname, "node_modules/server-only/empty.js"), "@": path.resolve(import.meta.dirname, ".") } }, test: { environment: "node" } });
