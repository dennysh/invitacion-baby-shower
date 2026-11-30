import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import type { Repositorio } from "@/lib/datos/tipos";
import { esquemaEvento } from "@/lib/esquema-evento";

vi.mock("server-only", () => ({}));
const eventoDireccion = esquemaEvento.parse({
  slug: "fixture-api",
  tipo: "baby_shower",
  padres: "Ada y Turing",
  titulo: { es: "Fiesta", en: "Party" },
  frase: { es: "Una fiesta", en: "A party" },
  fecha: "2027-05-10T14:00:00-05:00",
  plantilla: "carta",
  idioma: "es",
  entrega: { modo: "direccion", direccion: "Avenida Inventada 456, Quito" },
  regalos: [{ id: "regalo-api", nombre: { es: "Regalo", en: "Gift" }, precio: 10, tipo: "producto" }],
});
const eventoDefault = esquemaEvento.parse({ ...eventoDireccion, slug: "fixture-default", entrega: undefined });

vi.mock("@/lib/eventos", () => ({
  buscarEvento: (slug: string) => [eventoDireccion, eventoDefault].find((evento) => evento.slug === slug),
  eventos: [eventoDireccion, eventoDefault],
}));
vi.mock("@/content/eventos-privado/anfitriones", () => ({ correoAnfitrion: () => "fixture@example.test" }));

const parametros = (slug: string, id?: string) => ({ params: Promise.resolve(id ? { slug, id } : { slug }) });
const post = (body: unknown) => new Request("http://localhost", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
let repo: Repositorio;

describe("ENCARGO 10 · privacidad de la dirección por API", () => {
  beforeEach(() => {
    process.env.DATA_BACKEND = "memoria";
    delete process.env.ENTREGA_DIRECCION_FIXTURE_API;
    repo = crearRepositorioMemoria();
    (globalThis as typeof globalThis & { __eventosRepositorio?: Repositorio }).__eventosRepositorio = repo;
  });

  afterEach(() => {
    delete (globalThis as typeof globalThis & { __eventosRepositorio?: Repositorio }).__eventosRepositorio;
    delete process.env.DATA_BACKEND;
    delete process.env.ENTREGA_DIRECCION_FIXTURE_API;
  });

  it("no incluye dirección en el listado público; reserva válida y consulta válida sí la devuelven", async () => {
    const { GET: listar } = await import("@/app/api/eventos/[slug]/regalos/route");
    const { POST: reservar } = await import("@/app/api/eventos/[slug]/regalos/[id]/reservar/route");
    const { POST: consultar } = await import("@/app/api/eventos/[slug]/reservas/[id]/consulta/route");
    const lista = await listar(new Request("http://localhost"), parametros("fixture-api"));
    expect(await lista.text()).not.toContain("Avenida Inventada 456");

    const respuestaReserva = await reservar(post({ nombre: "Invitada Ficticia" }), parametros("fixture-api", "regalo-api"));
    expect(respuestaReserva.status).toBe(201);
    const credenciales = await respuestaReserva.json() as { id: string; token: string; entrega?: { direccion: string } };
    expect(credenciales.entrega?.direccion).toBe("Avenida Inventada 456, Quito");

    const respuestaConsulta = await consultar(post({ token: credenciales.token }), parametros("fixture-api", credenciales.id));
    expect(respuestaConsulta.status).toBe(200);
    expect(await respuestaConsulta.text()).toContain("Avenida Inventada 456");
  });

  it("no devuelve dirección a un token falso ni a un token válido de otra reserva", async () => {
    const { POST: reservar } = await import("@/app/api/eventos/[slug]/regalos/[id]/reservar/route");
    const { POST: consultar } = await import("@/app/api/eventos/[slug]/reservas/[id]/consulta/route");
    const una = await reservar(post({ nombre: "Invitada A" }), parametros("fixture-api", "regalo-api"));
    const a = await una.json() as { id: string; token: string };
    const otraRepo = crearRepositorioMemoria();
    (globalThis as typeof globalThis & { __eventosRepositorio?: Repositorio }).__eventosRepositorio = otraRepo;
    const otra = await reservar(post({ nombre: "Invitada B" }), parametros("fixture-api", "regalo-api"));
    const b = await otra.json() as { id: string; token: string };
    (globalThis as typeof globalThis & { __eventosRepositorio?: Repositorio }).__eventosRepositorio = repo;

    for (const body of [{ token: "f".repeat(64) }, { token: b.token }]) {
      const response = await consultar(post(body), parametros("fixture-api", a.id));
      expect(response.status).toBe(409);
      expect(await response.text()).not.toContain("Avenida Inventada 456");
    }
  });

  it("lee ENTREGA_DIRECCION_<SLUG> solo al reservar y conserva modo evento por defecto", async () => {
    process.env.ENTREGA_DIRECCION_FIXTURE_API = "Dirección de variable ficticia 789";
    const { POST: reservar } = await import("@/app/api/eventos/[slug]/regalos/[id]/reservar/route");
    const conVariable = await reservar(post({ nombre: "Invitada C" }), parametros("fixture-api", "regalo-api"));
    expect((await conVariable.json() as { entrega: { direccion: string } }).entrega.direccion).toBe("Dirección de variable ficticia 789");

    const sinDireccion = await reservar(post({ nombre: "Invitada D" }), parametros("fixture-default", "regalo-api"));
    const data = await sinDireccion.json() as Record<string, unknown>;
    expect(data).not.toHaveProperty("entrega");
    expect(JSON.stringify(data)).not.toContain("Dirección de variable ficticia 789");
  });
});

