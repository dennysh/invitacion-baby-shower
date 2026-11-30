import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Repositorio } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { crearToken, hashToken } from "@/lib/datos/seguridad";
import { manejarPeticion } from "@/lib/datos/http";
import { correoAnfitrion } from "@/content/eventos-privado/anfitriones";
import InvitationPage, { generateMetadata } from "@/app/[lang]/[slug]/page";
import { CARTA, CAJITA, leer, reloj, regalo, solicitud } from "./soporte-regalos";

vi.mock("server-only", () => ({}));
vi.mock("next/font/google", () => ({
  Baskervville: () => ({ variable: "font-baskervville" }),
  Source_Sans_3: () => ({ variable: "font-source-sans" }),
}));

const soporte = vi.hoisted(() => ({ repo: undefined as Repositorio | undefined }));
vi.mock("@/lib/datos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/datos")>()),
  obtenerRepositorio: () => {
    if (!soporte.repo) throw new Error("Repositorio de prueba no preparado");
    return soporte.repo;
  },
}));

const RAIZ = process.cwd();

function archivosFuente(directorio: string): string[] {
  return readdirSync(directorio).flatMap((nombre) => {
    const ruta = join(directorio, nombre);
    if (statSync(ruta).isDirectory()) return nombre.startsWith(".") || nombre === "node_modules" ? [] : archivosFuente(ruta);
    return /\.(ts|tsx|mts|mjs|js)$/.test(nombre) ? [ruta] : [];
  });
}

describe("L4 · correo del anfitrión", () => {
  const correo = correoAnfitrion(CARTA);
  let repo: Repositorio;

  beforeEach(() => {
    repo = crearRepositorioMemoria({ ahora: reloj().ahora });
    soporte.repo = repo;
  });

  it("el correo del anfitrión tiene forma de correo", () => {
    expect(correo).toMatch(/^[^@\s]+@[^@\s]+$/);
  });

  it.each([CARTA, CAJITA])("GET regalos de %s no incluye el correo ni ningún @", async (slug) => {
    const respuesta = await manejarPeticion(new Request("http://localhost/api"), { slug }, "listar");
    const texto = await respuesta.text();
    expect(texto).not.toContain(correo);
    expect(texto).not.toMatch(/@/);
  });

  it("GET regalos sigue sin correo cuando hay reservas activas y completadas", async () => {
    const tokenA = crearToken();
    const reservaA = await repo.reservar(CARTA, regalo("panales"), "Ana", hashToken(tokenA));
    await repo.cambiarReserva(CARTA, reservaA.id, hashToken(tokenA), "enviado");
    await repo.reservar(CARTA, regalo("coche"), "Luis", hashToken(crearToken()));

    const texto = await (await manejarPeticion(new Request("http://localhost/api"), { slug: CARTA }, "listar")).text();
    expect(texto).not.toContain(correo);
    expect(texto).not.toMatch(/@/);
  });

  it("la respuesta de reservar sí entrega el correo", async () => {
    const r = await leer(await manejarPeticion(solicitud({ nombre: "Ana" }), { slug: CARTA, id: "panales" }, "reservar"));
    expect(r.status).toBe(201);
    expect(r.cuerpo.correo).toBe(correo);
  });

  it.each([
    [CARTA, "es"],
    [CARTA, "en"],
    [CAJITA, "es"],
    [CAJITA, "en"],
  ] as const)("el HTML renderizado de %s (%s) no contiene el correo", async (slug, lang) => {
    const elemento = await InvitationPage({ params: Promise.resolve({ lang, slug }) });
    const html = renderToStaticMarkup(elemento);
    expect(html).not.toContain(correo);
    expect(html).not.toMatch(/@/);
  });

  it.each([CARTA, CAJITA])("la metadata de %s no incluye el correo", async (slug) => {
    const metadata = await generateMetadata({ params: Promise.resolve({ lang: "es", slug }) });
    expect(JSON.stringify(metadata)).not.toContain(correo);
  });

  it("ningún módulo que llega al cliente importa content/eventos-privado", () => {
    const origenes = ["app", "components", "lib", "content", "scripts", "proxy.ts", "instrumentation.ts"].map((p) => join(RAIZ, p));
    const incumplen = origenes
      .flatMap((origen) => (statSync(origen).isDirectory() ? archivosFuente(origen) : [origen]))
      .filter((archivo) => readFileSync(archivo, "utf8").includes("eventos-privado"))
      .map((archivo) => relative(RAIZ, archivo));

    // Única excepción: el manejador de servidor que entrega el correo en la respuesta de reservar.
    expect(incumplen).toEqual(["lib/datos/http.ts"]);
  });
});
