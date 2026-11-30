import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CARPETA = join(process.cwd(), "supabase", "migrations");

const sqlCompleto = readdirSync(CARPETA)
  .filter((nombre) => nombre.endsWith(".sql"))
  .sort()
  .map((nombre) => readFileSync(join(CARPETA, nombre), "utf8"))
  .join("\n");

// Quita comentarios de línea y normaliza para comparar sin depender de mayúsculas ni saltos.
const sql = sqlCompleto
  .split("\n")
  .map((linea) => linea.replace(/--.*$/, ""))
  .join("\n")
  .toLowerCase()
  .replace(/\s+/g, " ");

const tablas = [...sql.matchAll(/create table (?:if not exists )?public\.(\w+)/g)].map((m) => m[1] ?? "");
const funciones = [...sql.matchAll(/create (?:or replace )?function public\.(\w+)/g)].map((m) => m[1] ?? "");
const politicas = [...sql.matchAll(/create policy [^;]*;/g)].map((m) => m[0]);

describe("L6 · migraciones SQL", () => {
  it("hay migraciones y definen tablas", () => {
    expect(sqlCompleto.length).toBeGreaterThan(0);
    expect(tablas.length).toBeGreaterThan(0);
  });

  it("todas las tablas activan row level security", () => {
    for (const tabla of tablas) {
      expect(sql, `RLS en ${tabla}`).toMatch(new RegExp(`alter table public\\.${tabla} enable row level security;`));
    }
  });

  it("ninguna migración desactiva row level security", () => {
    expect(sql).not.toMatch(/disable row level security/);
  });

  it("ninguna política se crea para anon ni para public", () => {
    for (const politica of politicas) {
      expect(politica, politica).not.toMatch(/\bto\b[^;]*\b(anon|public)\b/);
      expect(politica, `política sin rol explícito: ${politica}`).toMatch(/\bto\b/);
    }
  });

  it("no se conceden privilegios a anon ni a public", () => {
    expect(sql).not.toMatch(/grant [^;]*\bto (anon|public)\b/);
  });

  it("las funciones SQL no son ejecutables por anon ni authenticated", () => {
    for (const funcion of funciones) {
      expect(sql, `revoke en ${funcion}`).toMatch(new RegExp(`revoke all on function public\\.${funcion}\\([^)]*\\) from [^;]*\\banon\\b[^;]*;`));
    }
  });
});
