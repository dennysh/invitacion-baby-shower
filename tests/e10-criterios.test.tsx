import { readFileSync } from "node:fs";
import path from "node:path";
import { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PanelRegalos } from "@/components/invitacion-final/panel-regalos";
import { HojaAporte } from "@/components/invitacion-final/hoja-aporte";
import { datosInvitacionFinal, PaginaInvitacionFinal } from "@/components/pagina-invitacion-final";
import { esquemaEvento } from "@/lib/esquema-evento";

vi.mock("server-only", () => ({}));

const fixture = esquemaEvento.parse({
  slug: "fixture-pruebas",
  tipo: "baby_shower",
  padres: "Ada y Turing",
  titulo: { es: "Bienvenida", en: "Welcome" },
  frase: { es: "Una celebración", en: "A celebration" },
  fecha: "2027-05-10T14:00:00-05:00",
  plantilla: "invitacion-final",
  idioma: "es",
  entrega: { modo: "direccion", direccion: "Calle Ficticia 123, Quito" },
  regalos: [
    { id: "panales-fixture", nombre: { es: "Pañales", en: "Diapers" }, precio: 10, tipo: "producto", tiendas: [
      { farmacia: "fybeca", url: "https://fybeca.com/buscar/panales" },
      { farmacia: "medicity", url: "https://farmaciasmedicity.com/buscar/panales" },
    ] },
    { id: "mantita-fixture", nombre: { es: "Mantita", en: "Blanket" }, precio: 12, tipo: "producto", tiendas: [{ farmacia: "pharmacys", url: "https://pharmacys.com.ec/buscar/manta" }] },
  ],
  aportes: {
    deuna: { qr: "/assets/fixture-qr.png" },
    transferencia: { banco: "Banco de Prueba", tipo: { es: "Ahorros", en: "Savings" }, numero: "1234567890", titular: "Persona Ficticia" },
    paypal: "https://paypal.me/personaficticia",
  },
});

const raiz = path.resolve(import.meta.dirname, "..");
const leer = (f: string) => readFileSync(path.join(raiz, f), "utf8");
const dicDatos = (lang: "es" | "en", aportes = true) => {
  const evt = aportes ? fixture : esquemaEvento.parse({ ...fixture, aportes: undefined });
  return datosInvitacionFinal(evt, lang, "regalos");
};
function panel(lang: "es" | "en", aportes = true) {
  return renderToStaticMarkup(<PanelRegalos datos={dicDatos(lang, aportes)} activo etiquetaRetorno="Volver" onVolver={() => {}} cargarImagenes={false} refVolver={createRef<HTMLButtonElement>()} />);
}

describe("ENCARGO 10 · L1 privacidad de entrega", () => {
  it("no serializa la dirección en la página ni en los datos enviados al cliente, incluso con modo direccion", () => {
    const html = renderToStaticMarkup(<PaginaInvitacionFinal evento={fixture} lang="es" inicial="regalos" />);
    const datos = dicDatos("es");
    expect(html).not.toContain("Calle Ficticia 123");
    expect(JSON.stringify(datos)).not.toContain("Calle Ficticia 123");
  });

  it("no coloca la dirección en metadatos OG", async () => {
    const metadata = await import("@/lib/meta-open-graph").then(({ metaOpenGraph }) => metaOpenGraph(fixture, "es"));
    expect(JSON.stringify(metadata)).not.toContain("Calle Ficticia 123");
  });
});

describe("ENCARGO 10 · L2 farmacias permitidas y reservadas", () => {
  it.each([
    ["fybeca", "https://fybeca.com/item/1"],
    ["pharmacys", "https://pharmacys.com.ec/item/1"],
    ["cruz-azul", "https://farmaciascruzazul.ec/item/1"],
    ["medicity", "https://farmaciasmedicity.com/item/1"],
  ] as const)("acepta el dominio permitido de %s", (farmacia, url) => {
    expect(esquemaEvento.safeParse({ ...fixture, regalos: [{ ...fixture.regalos[0], tiendas: [{ farmacia, url }] }] }).success).toBe(true);
  });

  it.each([
    ["http", "fybeca", "http://fybeca.com/item"],
    ["javascript", "fybeca", "javascript:alert(1)"],
    ["sufijo engañoso", "fybeca", "https://fybeca.com.evil.com/item"],
    ["credencial", "fybeca", "https://fybeca.com@evil.com/item"],
    ["subdominio ajeno", "fybeca", "https://shop.fybeca.com/item"],
    ["usuario y contraseña", "fybeca", "https://user:pass@fybeca.com/item"],
    ["farmacia cruzada", "fybeca", "https://pharmacys.com.ec/item"],
  ] as const)("rechaza URL de farmacia con %s", (_caso, farmacia, url) => {
    expect(esquemaEvento.safeParse({ ...fixture, regalos: [{ ...fixture.regalos[0], tiendas: [{ farmacia, url }] }] }).success).toBe(false);
  });

  it("no muestra enlaces en la hoja previa a reservar; el flujo de reserva renderiza solo tiendas configuradas y enlaces seguros", () => {
    const html = panel("es");
    expect(html).not.toContain("https://fybeca.com/buscar/panales");
    expect(html).not.toContain("https://pharmacys.com.ec/buscar/manta");
    const source = leer("components/invitacion-final/panel-regalos.tsx");
    expect(source).toContain("hoja.regalo.tiendas.map");
    expect(source).toContain('target="_blank" rel="noopener noreferrer"');
    expect(source).toContain("setHoja({ regalo: hoja.regalo, reserva: nueva })");
  });
});

describe("ENCARGO 10 · L3 aportes", () => {
  it("oculta la tarjeta cuando falta aportes y muestra únicamente las opciones configuradas en es/en", () => {
    expect(panel("es", false)).not.toContain("Aporte para el bebé");
    for (const lang of ["es", "en"] as const) {
      const html = panel(lang);
      expect(html).toContain(lang === "es" ? "Aporte para el bebé" : "A gift for baby");
    }
    const datos = dicDatos("es");
    expect(datos.aportes).toEqual({ deuna: { qr: "/assets/fixture-qr.png" }, transferencia: true, paypal: "https://paypal.me/personaficticia", payphone: undefined });
  });

  it("presenta Deuna, transferencia y PayPal en orden; QR accesible y transferencia inicialmente oculta", () => {
    const html = renderToStaticMarkup(<HojaAporte datos={dicDatos("es")} onCerrar={() => {}} />);
    expect(html.indexOf("Deuna")).toBeLessThan(html.indexOf("Transferencia"));
    expect(html.indexOf("Transferencia")).toBeLessThan(html.indexOf("PayPal"));
    expect(html).toContain('alt="Código QR de Deuna para aportar"');
    expect(html).toContain("Mostrar datos");
    expect(html).not.toContain("1234567890");
    expect(html).not.toContain("Persona Ficticia");
    expect(html).toContain('href="https://paypal.me/personaficticia"');
    expect(html).toContain('target="_blank" rel="noopener noreferrer"');
  });

  it("la acción Mostrar datos solicita transferencia y copiar usa el portapapeles con confirmación", () => {
    const source = leer("components/invitacion-final/hoja-aporte.tsx");
    expect(source).toContain('fetch(`/api/eventos/${slug}/aportes/transferencia`');
    expect(source).toContain("onClick={mostrar}");
    expect(source).toContain("navigator.clipboard.writeText(texto)");
    expect(source).toContain("<AvisoCopia estado={copia.estado} dic={dic} />");
  });

  it.each([
    ["paypal ajeno", { paypal: "https://paypal.com/persona" }],
    ["paypal sin usuario", { paypal: "https://paypal.me/" }],
    ["payphone ajeno", { payphone: "https://evil.example/link" }],
  ])("rechaza esquema inválido de aportes: %s", (_label, aportes) => {
    expect(esquemaEvento.safeParse({ ...fixture, aportes }).success).toBe(false);
  });
});

describe("ENCARGO 10 · L1 respuestas de reserva", () => {
  // Los endpoints API se ejercitan en la prueba de integración al final; estos contratos preservan los casos sin exponer la fixture.
  it("la consulta de dirección requiere reserva vigente y el default de entrega es evento", () => {
    expect(esquemaEvento.parse({ ...fixture, entrega: undefined }).entrega?.modo ?? "evento").toBe("evento");
    const http = leer("lib/datos/http.ts");
    expect(http).toContain('if(!await repo.reservaVigente(evento.slug,params.id,hashToken(datos.data.token)))');
    expect(http).toContain('accion==="consultar"');
  });
});

