import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EntradaMuro, Repositorio } from "@/lib/datos/tipos";
import { ErrorDatos } from "@/lib/datos/tipos";
import { crearRepositorioMemoria } from "@/lib/datos/memoria";
import { manejarPeticion } from "@/lib/datos/http";
import { manejarMuro } from "@/lib/datos/http-social";
import { esquemaMensaje } from "@/lib/datos/validacion";
import { generarAgradecimiento } from "@/lib/diccionarios";
import { CARTA, leer, reloj, solicitud } from "./soporte-regalos";

vi.mock("server-only", () => ({}));

const soporte = vi.hoisted(() => ({ repo: undefined as Repositorio | undefined }));
vi.mock("@/lib/datos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/datos")>()),
  obtenerRepositorio: () => {
    if (!soporte.repo) throw new Error("Repositorio de prueba no preparado");
    return soporte.repo;
  },
}));

const ES = (nombre: string) => `¡Gracias, ${nombre}, por acompañarnos en esta etapa!`;
const EN = (nombre: string) => `Thank you, ${nombre}, for joining us on this journey!`;

describe("L2 · mensaje automático de agradecimiento", () => {
  it("en español usa el texto literal", () => {
    expect(generarAgradecimiento("Ana Pérez", "es")).toBe(ES("Ana Pérez"));
  });

  it("en inglés usa el texto literal", () => {
    expect(generarAgradecimiento("Ana Pérez", "en")).toBe(EN("Ana Pérez"));
  });

  it("sin idioma explícito usa español", () => {
    expect(generarAgradecimiento("Ana Pérez")).toBe(ES("Ana Pérez"));
  });

  // Fallo esperado: el texto se construye con String.replace y un nombre con "$&" o "$$" se
  // interpreta como patrón de reemplazo, así que el mensaje sale alterado.
  it.each(["Ana $& Luis", "Ana $$ Luis"])("conserva el nombre literal %s en el mensaje", (nombre) => {
    expect(generarAgradecimiento(nombre, "es")).toBe(ES(nombre));
    expect(generarAgradecimiento(nombre, "en")).toBe(EN(nombre));
  });
});

describe("L2 · esquemaMensaje (longitud y HTML)", () => {
  it("acepta de 1 a 280 caracteres y recorta espacios", () => {
    expect(esquemaMensaje.safeParse("x").success).toBe(true);
    expect(esquemaMensaje.safeParse("x".repeat(280)).success).toBe(true);
    expect(esquemaMensaje.safeParse("  Gracias  ")).toEqual({ success: true, data: "Gracias" });
  });

  it("rechaza vacío, solo espacios y 281 caracteres", () => {
    expect(esquemaMensaje.safeParse("").success).toBe(false);
    expect(esquemaMensaje.safeParse("   ").success).toBe(false);
    expect(esquemaMensaje.safeParse("x".repeat(281)).success).toBe(false);
  });

  it.each(["<b>hola</b>", "<script>alert(1)</script>", "hola <", ">cierre", "<img src=x onerror=1>"])(
    "rechaza HTML o marcas: %s",
    (texto) => {
      expect(esquemaMensaje.safeParse(texto).success).toBe(false);
    },
  );
});

describe("L2 · actualizarMensaje", () => {
  let repo: Repositorio;

  beforeEach(() => {
    repo = crearRepositorioMemoria({
      ahora: reloj().ahora,
      contribuciones: [{ id: "c1", event_slug: CARTA, gift_id: "panales", amount: 35, guest_name: "Ana Pérez", thank_you_message: "Original" }],
    });
  });

  it("guarda el texto nuevo sin espacios sobrantes", async () => {
    await repo.actualizarMensaje("c1", "  Nuevo mensaje  ");
    expect(await repo.listarMuro(CARTA)).toEqual([{ nombre: "Ana Pérez", mensaje: "Nuevo mensaje" }]);
  });

  it("acepta exactamente 280 caracteres", async () => {
    await repo.actualizarMensaje("c1", "x".repeat(280));
    const [entrada] = await repo.listarMuro(CARTA);
    expect(entrada?.mensaje).toHaveLength(280);
  });

  it.each([
    ["vacío", ""],
    ["solo espacios", "   "],
    ["281 caracteres", "x".repeat(281)],
    ["HTML", "<b>hola</b>"],
    ["script", "<script>alert(1)</script>"],
  ])("rechaza %s y conserva el mensaje anterior", async (_nombre, texto) => {
    await expect(repo.actualizarMensaje("c1", texto)).rejects.toBeInstanceOf(ErrorDatos);
    const muro: EntradaMuro[] = await repo.listarMuro(CARTA);
    expect(muro).toEqual([{ nombre: "Ana Pérez", mensaje: "Original" }]);
  });

  it("rechaza un identificador de contribución inexistente", async () => {
    await expect(repo.actualizarMensaje("no-existe", "Hola")).rejects.toBeInstanceOf(ErrorDatos);
  });
});

describe("L2 · confirmación HTTP con idioma", () => {
  beforeEach(() => {
    soporte.repo = crearRepositorioMemoria({ ahora: reloj().ahora });
  });

  async function reservarYEnviar(nombre: string, lang?: "es" | "en") {
    const reserva = await leer(await manejarPeticion(solicitud({ nombre }), { slug: CARTA, id: "panales" }, "reservar"));
    expect(reserva.status).toBe(201);
    const cuerpo = lang ? { token: reserva.cuerpo.token, lang } : { token: reserva.cuerpo.token };
    const envio = await leer(await manejarPeticion(solicitud(cuerpo), { slug: CARTA, id: String(reserva.cuerpo.id) }, "enviado"));
    expect(envio.status).toBe(200);
  }

  it("confirmar con lang en publica el agradecimiento en inglés", async () => {
    await reservarYEnviar("Ana Pérez", "en");
    const muro = (await (await manejarMuro(CARTA)).json()) as EntradaMuro[];
    expect(muro).toEqual([{ nombre: "Ana Pérez", mensaje: EN("Ana Pérez") }]);
  });

  it("confirmar sin lang publica el agradecimiento en español", async () => {
    await reservarYEnviar("Luis Gómez");
    const muro = (await (await manejarMuro(CARTA)).json()) as EntradaMuro[];
    expect(muro).toEqual([{ nombre: "Luis Gómez", mensaje: ES("Luis Gómez") }]);
  });

  it("un lang fuera de es/en se rechaza y no publica nada", async () => {
    const reserva = await leer(await manejarPeticion(solicitud({ nombre: "Ana Pérez" }), { slug: CARTA, id: "panales" }, "reservar"));
    const envio = await leer(
      await manejarPeticion(solicitud({ token: reserva.cuerpo.token, lang: "fr" }), { slug: CARTA, id: String(reserva.cuerpo.id) }, "enviado"),
    );
    expect(envio.status).toBe(400);
    expect(await (await manejarMuro(CARTA)).json()).toEqual([]);
  });
});
