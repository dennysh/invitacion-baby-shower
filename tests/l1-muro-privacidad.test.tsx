import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Aporte, Contribucion, EntradaMuro, Repositorio } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { manejarMuro } from "@/lib/datos/http-social";
import { prepararMuro } from "@/lib/datos/muro-encuesta";
import { PaginaInvitacion } from "@/components/pagina-invitacion";
import { diccionarios } from "@/lib/diccionarios";
import { CAJITA, CARTA, evento, regalo } from "./soporte-regalos";

vi.mock("server-only", () => ({}));

const soporte = vi.hoisted(() => ({ repo: undefined as Repositorio | undefined }));
vi.mock("@/lib/datos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/datos")>()),
  obtenerRepositorio: () => {
    if (!soporte.repo) throw new Error("Repositorio de prueba no preparado");
    return soporte.repo;
  },
}));

// Contribuciones con montos y métodos de pago: el muro solo debe mostrar nombre y mensaje.
const CONTRIBUCIONES: Contribucion[] = [
  { id: "c1", event_slug: CARTA, gift_id: "panales", amount: 35, guest_name: "Ana Pérez", thank_you_message: "Gracias, Ana", method: "amazon_gift_card" },
  { id: "c2", event_slug: CARTA, gift_id: "moises", amount: 120, guest_name: "Luis Gómez", thank_you_message: "Gracias, Luis", method: "amazon_gift_card" },
  { id: "c3", event_slug: CARTA, gift_id: "coche", amount: 999, guest_name: "Ana Pérez", thank_you_message: "Segundo mensaje de Ana", method: "amazon_gift_card" },
  { id: "c4", event_slug: CARTA, gift_id: "aporte", amount: 4321, guest_name: "Marta Ruiz", thank_you_message: "Gracias, Marta", method: "efectivo" },
  { id: "c5", event_slug: CAJITA, gift_id: "panales", amount: 77, guest_name: "Sofía Vega", thank_you_message: "Gracias, Sofía", method: "amazon_gift_card" },
];

// Aporte sin nombre de invitado: no debe aparecer en el muro.
const APORTES_ANONIMOS: Aporte[] = [{ event_slug: CARTA, gift_id: "coche", amount: 50 }];

const PROHIBIDOS = [
  "amount", "monto", "method", "gift_id", "amazon", "gift_card", "efectivo",
  "35", "120", "999", "4321", "77",
  "panales", "moises", "coche", "aporte",
  regalo("panales").nombre.es, regalo("moises").nombre.es, regalo("coche").nombre.es, regalo("aporte").nombre.es,
  regalo("panales").nombre.en, regalo("moises").nombre.en, regalo("coche").nombre.en, regalo("aporte").nombre.en,
  diccionarios.es.amount, diccionarios.es.reserve, diccionarios.es.searchAmazon,
];

/** Generador pseudoaleatorio con semilla (mulberry32): mismo número, misma secuencia. */
function semilla(valor: number): () => number {
  let estado = valor >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function repositorioCon(aleatorio: () => number = semilla(1)): Repositorio {
  return crearRepositorioMemoria({ aportes: APORTES_ANONIMOS, contribuciones: CONTRIBUCIONES, aleatorio });
}

describe("L1 · el muro no expone dinero, método ni regalo", () => {
  beforeEach(() => {
    soporte.repo = repositorioCon();
  });

  it("la respuesta JSON solo trae nombre y mensaje por entrada", async () => {
    const respuesta = await manejarMuro(CARTA);
    expect(respuesta.status).toBe(200);
    const cuerpo = (await respuesta.json()) as EntradaMuro[];

    expect(Array.isArray(cuerpo)).toBe(true);
    for (const entrada of cuerpo) {
      expect(Object.keys(entrada).sort()).toEqual(["mensaje", "nombre"]);
    }
  });

  it("el JSON del muro no contiene montos, métodos ni nombres de regalo", async () => {
    const texto = await (await manejarMuro(CARTA)).text();
    for (const termino of PROHIBIDOS) {
      expect(texto.toLowerCase(), termino).not.toContain(termino.toLowerCase());
    }
  });

  it("el HTML de la sección del muro no contiene montos, métodos ni nombres de regalo", async () => {
    const muro = await repositorioCon().listarMuro(CARTA);
    const html = renderToStaticMarkup(<PaginaInvitacion evento={evento()} lang="es" muro={muro} />);
    const seccion = html.match(/<section id="gracias"[\s\S]*?<\/section>/)?.[0] ?? "";

    expect(seccion).toContain("Ana Pérez");
    expect(seccion).toContain("Marta Ruiz");
    for (const termino of PROHIBIDOS) {
      expect(seccion.toLowerCase(), termino).not.toContain(termino.toLowerCase());
    }
  });

  it("un aporte sin nombre de invitado no aparece en el muro", async () => {
    const cuerpo = (await (await manejarMuro(CARTA)).json()) as EntradaMuro[];
    // Tres invitados distintos: Ana, Luis y Marta. El aporte anónimo de 50 no suma entrada.
    expect(cuerpo).toHaveLength(3);
    expect(cuerpo.every((e) => e.nombre.length > 0)).toBe(true);
  });

  it("las contribuciones de otro evento no aparecen en el muro", async () => {
    const cuerpo = (await (await manejarMuro(CARTA)).json()) as EntradaMuro[];
    expect(cuerpo.map((e) => e.nombre)).not.toContain("Sofía Vega");
  });
});

describe("L1 · el muro deduplica nombres", () => {
  beforeEach(() => {
    soporte.repo = repositorioCon();
  });

  it("un invitado con dos contribuciones aparece una sola vez", async () => {
    const cuerpo = (await (await manejarMuro(CARTA)).json()) as EntradaMuro[];
    const nombres = cuerpo.map((e) => e.nombre);

    expect(nombres.filter((n) => n === "Ana Pérez")).toHaveLength(1);
    expect(new Set(nombres).size).toBe(nombres.length);
    expect([...nombres].sort()).toEqual(["Ana Pérez", "Luis Gómez", "Marta Ruiz"]);
  });

  it("en el HTML cada nombre aparece una sola vez", () => {
    const muro = prepararMuro(
      [
        { nombre: "Ana Pérez", mensaje: "Uno" },
        { nombre: "Ana Pérez", mensaje: "Dos" },
      ],
      semilla(3),
    );
    const html = renderToStaticMarkup(<PaginaInvitacion evento={evento()} lang="es" muro={muro} />);
    expect(html.match(/<strong>Ana Pérez<\/strong>/g)).toHaveLength(1);
  });
});

describe("L1 · el orden del muro varía con la semilla", () => {
  it("la misma semilla produce el mismo orden", async () => {
    const primero = (await (await manejarMuro(CARTA)).json()) as EntradaMuro[];
    soporte.repo = repositorioCon(semilla(1));
    const segundo = (await (await manejarMuro(CARTA)).json()) as EntradaMuro[];
    expect(segundo).toEqual(primero);
  });

  it("distintas semillas producen más de un orden", async () => {
    const ordenes = new Set<string>();
    for (let semillaActual = 1; semillaActual <= 20; semillaActual++) {
      soporte.repo = repositorioCon(semilla(semillaActual));
      const cuerpo = (await (await manejarMuro(CARTA)).json()) as EntradaMuro[];
      ordenes.add(cuerpo.map((e) => e.nombre).join("|"));
    }
    expect(ordenes.size).toBeGreaterThan(1);
  });
});
