import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import type { Repositorio } from "@/lib/datos/tipos";
import { eventos } from "@/lib/eventos";
import { POST as enviarRsvp } from "@/app/api/eventos/[slug]/rsvp/route";
import { POST as reservarRegalo } from "@/app/api/eventos/[slug]/regalos/[id]/reservar/route";
import { GET as listarRegalos } from "@/app/api/eventos/[slug]/regalos/route";

vi.mock("server-only", () => ({}));
const slug = "dennys-y-lisbeth";
const evento = eventos.find((e) => e.slug === slug)!;
const params = (id?: string) => ({ params: Promise.resolve(id ? { slug, id } : { slug }) });
const req = (body: unknown) => new Request("http://localhost", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
let repo: Repositorio;
let guardado: unknown[];

describe("E09 · API real con repositorio memoria", () => {
  beforeEach(() => {
    process.env.DATA_BACKEND = "memoria";
    repo = crearRepositorioMemoria();
    guardado = [];
    const guardar = repo.guardarRsvp.bind(repo);
    repo.guardarRsvp = async (s, datos) => { guardado.push({ slug: s, ...datos }); await guardar(s, datos); };
    (globalThis as typeof globalThis & { __eventosRepositorio?: Repositorio }).__eventosRepositorio = repo;
  });
  afterEach(() => { delete (globalThis as typeof globalThis & { __eventosRepositorio?: Repositorio }).__eventosRepositorio; delete process.env.DATA_BACKEND; });

  it("guarda RSVP válido con acompañante como 1 y devuelve éxito para mostrar gracias", async () => {
    const response = await enviarRsvp(req({ nombre: "Luna Pruebas", asiste: true, acompanantes: 1, mensaje: "Allí estaré", website: "" }), params());
    expect(response.status).toBe(201);
    expect(guardado).toEqual([expect.objectContaining({ slug, nombre: "Luna Pruebas", asiste: true, acompanantes: 1, mensaje: "Allí estaré" })]);
  });
  it.each([
    ["vacío", { nombre: "", asiste: true, acompanantes: 0 }],
    ["largo", { nombre: "x".repeat(81), asiste: true, acompanantes: 0 }],
    ["honeypot", { nombre: "Luna", asiste: true, acompanantes: 0, website: "spam" }],
  ])("rechaza RSVP con nombre %s o honeypot", async (_label, body) => {
    expect((await enviarRsvp(req(body), params())).status).toBe(400);
    expect(guardado).toHaveLength(0);
  });
  it("reserva en servidor, lo muestra reservado al volver a listar y rechaza duplicado con 409", async () => {
    const regalo = evento.regalos.find((item) => item.tipo === "producto")!;
    expect(regalo).toBeDefined();
    const first = await reservarRegalo(req({ nombre: "Luna Pruebas" }), params(regalo.id));
    expect(first.status).toBe(201);
    const list = await listarRegalos(new Request("http://localhost"), params());
    const body = await list.json() as { regalos: Array<{ id: string; estado: string }> };
    expect(body.regalos.find((item) => item.id === regalo.id)?.estado).toBe("reservado");
    expect((await reservarRegalo(req({ nombre: "Otra persona" }), params(regalo.id))).status).toBe(409);
  });
});
