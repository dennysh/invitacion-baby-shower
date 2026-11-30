import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { EntradaMuro, Repositorio } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { crearRepositorioSupabase } from "@/lib/datos/supabase";
import { manejarMuro } from "@/lib/datos/http-social";
import { PaginaInvitacion } from "@/components/pagina-invitacion";
import { diccionarios } from "@/lib/diccionarios";
import { CARTA, evento, reloj } from "./soporte-regalos";

vi.mock("server-only", () => ({}));

// Cliente de Supabase falso: registra columnas y filtros, sin red.
const registro = vi.hoisted(() => ({ columnas: [] as string[], filtros: [] as string[], filas: [] as Record<string, unknown>[] }));
vi.mock("@supabase/supabase-js", () => {
  const crearConsulta = (): Record<string, unknown> => {
    const consulta: Record<string, unknown> = {
      select: (columnas: string) => {
        registro.columnas.push(columnas);
        return consulta;
      },
      eq: (columna: string, valor: string) => {
        registro.filtros.push(`${columna}=${valor}`);
        return consulta;
      },
      order: () => consulta,
      then: (ok: (valor: unknown) => unknown) => Promise.resolve({ data: registro.filas, error: null }).then(ok),
    };
    return consulta;
  };
  return { createClient: () => ({ from: () => crearConsulta() }) };
});

const soporte = vi.hoisted(() => ({ repo: undefined as Repositorio | undefined }));
vi.mock("@/lib/datos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/datos")>()),
  obtenerRepositorio: () => {
    if (!soporte.repo) throw new Error("Repositorio de prueba no preparado");
    return soporte.repo;
  },
}));

// Migración 0002 sin comentarios y en minúsculas, igual que la prueba L6.
const sql = readFileSync(join(process.cwd(), "supabase", "migrations", "0002_muro_encuesta.sql"), "utf8")
  .split("\n")
  .map((linea) => linea.replace(/--.*$/, ""))
  .join("\n")
  .toLowerCase()
  .replace(/\s+/g, " ");

const politicas = [...sql.matchAll(/create policy [^;]*;/g)].map((m) => m[0]);

describe("L5 · migración 0002: votos protegidos por RLS", () => {
  it("activa row level security en votes", () => {
    expect(sql).toMatch(/alter table public\.votes enable row level security;/);
  });

  it("revoca todo a anon y authenticated sobre votes", () => {
    expect(sql).toMatch(/revoke all on table public\.votes from anon, authenticated;/);
  });

  it("no crea políticas sobre votes", () => {
    expect(politicas.filter((p) => p.includes("public.votes") || p.includes(" votes "))).toEqual([]);
  });

  it("no crea políticas dirigidas a anon, authenticated ni public", () => {
    for (const politica of politicas) {
      expect(politica, politica).not.toMatch(/\bto (anon|authenticated|public)\b/);
    }
  });

  it("solo service_role recibe privilegios sobre votes", () => {
    expect(sql).toMatch(/grant all on table public\.votes to service_role;/);
    expect(sql).not.toMatch(/grant [^;]*\bto (anon|authenticated|public)\b/);
  });

  it("votar_encuesta no es ejecutable por anon ni authenticated", () => {
    expect(sql).toMatch(/revoke all on function public\.votar_encuesta\(text,text,text\) from public, anon, authenticated;/);
    expect(sql).toMatch(/grant execute on function public\.votar_encuesta\(text,text,text\) to service_role;/);
  });
});

describe("L5 · el muro no tiene ranking ni totales de dinero", () => {
  beforeEach(() => {
    registro.columnas = [];
    registro.filtros = [];
    registro.filas = [];
    soporte.repo = crearRepositorioMemoria({
      ahora: reloj().ahora,
      contribuciones: [
        { id: "c1", event_slug: CARTA, gift_id: "panales", amount: 35, guest_name: "Ana Pérez", thank_you_message: "Gracias, Ana", method: "amazon_gift_card" },
        { id: "c2", event_slug: CARTA, gift_id: "moises", amount: 120, guest_name: "Luis Gómez", thank_you_message: "Gracias, Luis", method: "amazon_gift_card" },
      ],
    });
  });

  it("cada entrada del JSON solo tiene nombre y mensaje, sin campos numéricos", async () => {
    const cuerpo = (await (await manejarMuro(CARTA)).json()) as EntradaMuro[];
    for (const entrada of cuerpo) {
      expect(Object.keys(entrada).sort()).toEqual(["mensaje", "nombre"]);
      expect(Object.values(entrada).every((valor) => typeof valor === "string")).toBe(true);
    }
  });

  it("el JSON del muro no contiene dígitos ni palabras de ranking o totales", async () => {
    const texto = await (await manejarMuro(CARTA)).text();
    expect(texto).not.toMatch(/\d/);
    expect(texto.toLowerCase()).not.toMatch(/ranking|total|top|monto|amount/);
  });

  it("el HTML del muro no contiene ranking ni totales", async () => {
    const muro = await soporte.repo!.listarMuro(CARTA);
    const html = renderToStaticMarkup(<PaginaInvitacion evento={evento()} lang="es" muro={muro} />);
    const seccion = html.match(/<section id="gracias"[\s\S]*?<\/section>/)?.[0] ?? "";
    const texto = seccion.replace(/<[^>]+>/g, " ");
    expect(texto).toContain("Ana Pérez");
    expect(texto).not.toMatch(/\d/);
    expect(texto.toLowerCase()).not.toMatch(/ranking|total|top|monto|amount|usd/);
  });

  it("sin invitados el muro devuelve una lista vacía", async () => {
    soporte.repo = crearRepositorioMemoria({ ahora: reloj().ahora });
    const respuesta = await manejarMuro(CARTA);
    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual([]);
  });

  it("sin invitados el HTML muestra el mensaje de muro vacío", () => {
    const html = renderToStaticMarkup(<PaginaInvitacion evento={evento()} lang="es" muro={[]} />);
    expect(html).toContain(diccionarios.es.emptyWall);
  });

  it("un evento desconocido responde 404", async () => {
    const respuesta = await manejarMuro("no-existe");
    expect(respuesta.status).toBe(404);
  });
});

describe("L5 · el muro de Supabase pide solo nombre y mensaje", () => {
  beforeEach(() => {
    registro.columnas = [];
    registro.filtros = [];
    registro.filas = [];
  });

  it("consulta solo guest_name y thank_you_message del evento pedido", async () => {
    registro.filas = [
      { guest_name: "Ana Pérez", thank_you_message: "Gracias, Ana", amount: 35, method: "amazon_gift_card" },
      { guest_name: "Luis Gómez", thank_you_message: null, amount: 120, method: "amazon_gift_card" },
    ];
    const repo = crearRepositorioSupabase("https://supabase.invalid", "clave-falsa");
    const muro = await repo.listarMuro(CARTA);

    expect(registro.columnas).toEqual(["guest_name,thank_you_message"]);
    expect(registro.filtros).toContain(`event_slug=${CARTA}`);
    expect(muro).toHaveLength(2);
    expect(muro.every((e) => Object.keys(e).sort().join() === "mensaje,nombre")).toBe(true);
    expect(JSON.stringify(muro)).not.toMatch(/35|120|amazon/);
  });
});
