import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Repositorio } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { manejarEstado, manejarRevelacion } from "@/lib/datos/revelacion";
import { manejarEncuesta } from "@/lib/datos/http-social";
import { PaginaInvitacion } from "@/components/pagina-invitacion";
import { diccionarios } from "@/lib/diccionarios";
import { CARTA, evento, solicitud, reloj } from "./soporte-regalos";
import { TOKEN_CARTA, configurarTokens, dispositivo, leerCrudo, peticionRevelar } from "./soporte-revelacion";

vi.mock("server-only", () => ({}));

const soporte = vi.hoisted(() => ({ repo: undefined as Repositorio | undefined }));
vi.mock("@/lib/datos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/datos")>()),
  obtenerRepositorio: () => {
    if (!soporte.repo) throw new Error("Repositorio de prueba no preparado");
    return soporte.repo;
  },
}));

// Género sintético del enum del servidor. Las etiquetas "Niño"/"Niña" de la encuesta son
// públicas por diseño, así que la fuga se busca en el estado, en las claves y en las marcas de revelación.
const GENERO = "girl";
const t = diccionarios.es;

let repo: Repositorio;
let restaurar: () => void;

beforeEach(() => {
  repo = crearRepositorioMemoria({ ahora: reloj("2027-03-01T12:00:00.000Z").ahora });
  soporte.repo = repo;
  restaurar = configurarTokens({ [CARTA]: TOKEN_CARTA });
});

afterEach(() => {
  restaurar();
});

const guardar = () =>
  manejarRevelacion(peticionRevelar({ accion: "guardar", gender: GENERO }, TOKEN_CARTA), CARTA).then(leerCrudo);
const revelar = () =>
  manejarRevelacion(peticionRevelar({ accion: "revelar" }, TOKEN_CARTA), CARTA).then(leerCrudo);
const estado = () => manejarEstado(CARTA).then(leerCrudo);
const votar = (n: number, guess: "nino" | "nina") =>
  manejarEncuesta(solicitud({ guess, deviceId: dispositivo(n) }), CARTA).then(leerCrudo);

function paginaPublica(estadoActual: Awaited<ReturnType<Repositorio["estadoRevelacion"]>>) {
  return renderToStaticMarkup(<PaginaInvitacion evento={evento()} lang="es" estado={estadoActual} />);
}

describe("L1 · antes de revelar, ninguna respuesta pública contiene el género", () => {
  it("/estado no revela el género guardado", async () => {
    expect((await guardar()).status).toBe(200);
    const r = await estado();
    expect(r.status).toBe(200);
    expect(r.cuerpo).toEqual({ revealed: false });
    expect(r.texto.includes(GENERO)).toBe(false);
    expect(r.texto.includes("gender")).toBe(false);
  });

  it("la respuesta de guardar no contiene el género", async () => {
    const r = await guardar();
    expect(r.cuerpo).toEqual({ saved: true });
    expect(r.texto.includes(GENERO)).toBe(false);
  });

  it("los votos públicos no incluyen el género ni sus claves", async () => {
    await guardar();
    for (const [n, guess] of [[1, "nino"], [2, "nina"]] as const) {
      const r = await votar(n, guess);
      expect(r.status).toBe(200);
      expect(Object.keys(r.cuerpo).sort()).toEqual(["nina", "nino", "total"]);
      expect(r.texto.includes(GENERO)).toBe(false);
      expect(r.texto.includes("gender")).toBe(false);
    }
  });

  it("la página pública no marca el género ni muestra el mensaje de revelación", async () => {
    await guardar();
    const html = paginaPublica(await repo.estadoRevelacion(CARTA));
    expect(html).not.toContain("data-reveal");
    expect(html).not.toContain("reveal-celebration");
    expect(html).not.toContain(t.correct.split("{")[0]);
    expect(html).not.toContain(`data-reveal="${GENERO}"`);
  });
});

describe("L1 · después de revelar, las respuestas públicas sí muestran el género", () => {
  it("/estado devuelve el género y el resultado", async () => {
    await guardar();
    await votar(1, "nino");
    await votar(2, "nina");
    expect((await revelar()).status).toBe(200);

    const r = await estado();
    expect(r.cuerpo).toEqual({ revealed: true, gender: GENERO, resultado: { nino: 50, nina: 50, total: 2 } });
  });

  it("la página pública marca el género y muestra el mensaje de revelación", async () => {
    await guardar();
    await revelar();
    const html = paginaPublica(await repo.estadoRevelacion(CARTA));
    expect(html).toContain(`data-reveal="${GENERO}"`);
    expect(html).toContain("reveal-celebration");
    expect(html).toContain(`<h2>${t.girl}</h2>`);
  });
});
