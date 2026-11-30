import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DialogoAporte } from "@/components/aporte";
import { ListaRegalos } from "@/components/participacion";
import { EstadoPago } from "@/components/estado-pago";
import { diccionarios } from "@/lib/diccionarios";
import type { MetodoPago, RegaloPublico } from "@/lib/datos/tipos";
import { CARTA, regalo } from "./soporte-regalos";

// ListaRegalos declara useState en este orden: regalos, demo, reservas, estado, busy, pasarelas, aporte.
// Sin `ui.lista` el hook se comporta como en el servidor (valor inicial), que es lo que usa DialogoAporte.
const ui = vi.hoisted(() => ({
  lista: null as null | { regalos: RegaloPublico[]; pasarelas: MetodoPago[] },
  llamadas: 0,
}));
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: (inicial: unknown) => {
    if (!ui.lista) return [inicial, () => undefined];
    const valores: unknown[] = [ui.lista.regalos, false, [], "", false, ui.lista.pasarelas, null];
    const indice = ui.llamadas++;
    return [indice < valores.length ? valores[indice] : inicial, () => undefined];
  },
  useEffect: () => undefined,
}));

const t = diccionarios.es;
const escapar = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Devuelve la etiqueta de apertura completa de un botón con ese texto, o null si no existe. */
const botonCon = (html: string, texto: string) => html.match(new RegExp(`<button[^>]*>${escapar(texto)}</button>`))?.[0] ?? null;

describe("L6 · el botón que abre el diálogo de aportes", () => {
  beforeEach(() => {
    ui.lista = null;
    ui.llamadas = 0;
  });

  it("sin pasarelas, 'Aportar' aparece como Próximamente y desactivado (producto y efectivo)", () => {
    ui.lista = { regalos: [{ ...regalo("panales"), estado: "disponible" as const }, { ...regalo("aporte"), estado: "disponible" as const }], pasarelas: [] };
    const html = renderToStaticMarkup(<ListaRegalos slug={CARTA} lang="es" t={t} />);
    const abridores = html.match(new RegExp(`<button[^>]*>${escapar(t.soon)}</button>`, "g")) ?? [];
    expect(abridores).toHaveLength(2);
    for (const abridor of abridores) expect(abridor).toContain("disabled");
    expect(html).not.toContain(`>${t.contributePart}<`);
  });

  it("con una pasarela, 'Aportar una parte' está activo y abre el diálogo", () => {
    ui.lista = { regalos: [{ ...regalo("panales"), estado: "disponible" as const }], pasarelas: ["paypal"] };
    const html = renderToStaticMarkup(<ListaRegalos slug={CARTA} lang="es" t={t} />);
    const abridor = botonCon(html, t.contributePart);
    expect(abridor).not.toBeNull();
    expect(abridor).not.toContain("disabled");
  });

  it("efectivo con pasarela: 'Aportar' activo", () => {
    ui.lista = { regalos: [{ ...regalo("aporte"), estado: "disponible" as const }], pasarelas: ["payphone"] };
    const html = renderToStaticMarkup(<ListaRegalos slug={CARTA} lang="es" t={t} />);
    const abridor = botonCon(html, t.contribute);
    expect(abridor).not.toBeNull();
    expect(abridor).not.toContain("disabled");
  });

  it("producto parcialmente financiado: 'Aportar lo que falta' activo con pasarela", () => {
    ui.lista = { regalos: [{ ...regalo("panales"), estado: "parcialmente financiado" as const, aportado: 10 }], pasarelas: ["paypal"] };
    const html = renderToStaticMarkup(<ListaRegalos slug={CARTA} lang="es" t={t} />);
    const abridor = botonCon(html, t.contributeRest);
    expect(abridor).not.toBeNull();
    expect(abridor).not.toContain("disabled");
  });
});

describe("L6 · interfaz del diálogo de aporte y retorno", () => {
  it("el envío del diálogo dice 'Continuar al pago' y solo se activa con una pasarela", () => {
    const g = { ...regalo("panales"), estado: "disponible" as const };
    const conPasarela = renderToStaticMarkup(<DialogoAporte slug={CARTA} lang="es" t={t} regalo={g} pasarelas={["paypal"]} onClose={() => {}} onError={() => {}} />);
    const envio = botonCon(conPasarela, t.payContinue);
    expect(envio).not.toBeNull();
    expect(envio).not.toContain("disabled");
    expect(conPasarela).not.toContain(`>${t.contribute}<`);

    const sinPasarela = renderToStaticMarkup(<DialogoAporte slug={CARTA} lang="es" t={t} regalo={g} pasarelas={[]} onClose={() => {}} onError={() => {}} />);
    expect(botonCon(sinPasarela, t.payContinue)).toContain("disabled");
    expect(sinPasarela).toContain(t.soonShort);
  });

  it("la página de retorno presenta estados y reintento cuando se agota", () => {
    const html = renderToStaticMarkup(<EstadoPago id="id" slug="evento" lang="es" t={t} />);
    expect(html).toContain(t.returnConfirming);
    expect(html).toContain(t.returnGiftList);
    expect(html).toContain(`href="/es/evento/regalos"`);
    expect(html).not.toContain(t.returnBack);
  });
});
