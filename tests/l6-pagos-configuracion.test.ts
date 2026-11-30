import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { pasarelaDeMetodo, validarPagos } from "@/lib/pagos/config";
import { pasarelasPublicas } from "@/lib/pagos/http";
import { pasarelaSimulada } from "@/lib/pagos/simulada";

describe("L6 · configuración segura de pagos", () => {
  it("simulada no está disponible ni opera en producción", () => {
    process.env.PAYMENTS_PROVIDER = "simulada"; vi.stubEnv("NODE_ENV", "production");
    expect(() => validarPagos()).toThrow(); expect(pasarelaSimulada.disponible()).toBe(false);
  });
  it("pasarelas sin credenciales quedan no disponibles y la migración activa RLS sin políticas anon", () => {
    vi.stubEnv("NODE_ENV", "test"); process.env.PAYMENTS_PROVIDER = "";
    delete process.env.PAYPAL_CLIENT_ID; delete process.env.PAYPAL_CLIENT_SECRET; delete process.env.PAYPAL_WEBHOOK_ID;
    delete process.env.PAYPHONE_TOKEN; delete process.env.PAYPHONE_WEBHOOK_TOKEN;
    expect(pasarelaDeMetodo("paypal")).toBeNull(); expect(pasarelaDeMetodo("payphone")).toBeNull(); expect(pasarelasPublicas()).toEqual([]);
    const sql = readFileSync("supabase/migrations/0004_pagos.sql", "utf8").toLowerCase();
    expect(sql).toMatch(/alter table public\.payments enable row level security/);
    expect(sql).not.toMatch(/create policy[^;]*\bto\s+(anon|public)\b/);
  });
  it("no expone secretos de pasarelas mediante NEXT_PUBLIC_", () => {
    for (const k of Object.keys(process.env)) expect(k).not.toMatch(/^NEXT_PUBLIC_(PAYPAL|PAYPHONE)/);
  });
});
