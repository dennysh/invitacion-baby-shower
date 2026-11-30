import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Countdown } from "@/components/countdown";
import { diccionarios } from "@/lib/diccionarios";

// Reloj simulado: el componente toma `ahora` de useState y no usa efectos en servidor.
const reloj = vi.hoisted(() => ({ ahora: null as number | null }));
vi.mock("react", () => ({
  useState: (inicial: unknown) => [reloj.ahora ?? inicial, () => undefined],
  useEffect: () => undefined,
}));

const FECHA = "2027-06-20T14:00:00-05:00";

function renderizar(ahora: number | null, lang: "es" | "en") {
  reloj.ahora = ahora;
  return renderToStaticMarkup(<Countdown fecha={FECHA} lugar="Quito, Ecuador" lang={lang} t={diccionarios[lang]} />);
}

describe("Countdown (L3)", () => {
  it("muestra días, horas, minutos y segundos en español", () => {
    const html = renderizar(Date.parse("2027-06-17T10:20:30-05:00"), "es");
    expect(html).toContain("Faltan");
    expect(html).toContain("<strong>3</strong><span>días</span>");
    expect(html).toContain("<strong>3</strong><span>horas</span>");
    expect(html).toContain("<strong>39</strong><span>minutos</span>");
    expect(html).toContain("<strong>30</strong><span>segundos</span>");
    expect(html).not.toContain("¡Hoy es el día!");
  });

  it("muestra el texto de 'hoy' al llegar a cero y oculta el contador", () => {
    const html = renderizar(Date.parse(FECHA), "es");
    expect(html).toContain("¡Hoy es el día!");
    expect(html).not.toContain("Faltan");
    expect(html).not.toContain("<span>días</span>");
  });

  it("muestra el texto de 'hoy' en inglés al llegar a cero", () => {
    const html = renderizar(Date.parse(FECHA), "en");
    expect(html).toContain("Today is the day!");
    expect(html).not.toContain("Time left");
  });

  it("muestra la fecha en la zona America/Guayaquil (14:00, no 19:00 UTC)", () => {
    const html = renderizar(Date.parse("2027-06-17T10:20:30-05:00"), "es");
    expect(html).toMatch(/2:00\s*p\.\s*m\./);
    expect(html).not.toMatch(/7:00\s*p\.\s*m\./);
    expect(html).toContain("Quito, Ecuador");
  });

  it("en inglés formatea la hora de Guayaquil (2:00 PM)", () => {
    const html = renderizar(Date.parse("2027-06-17T10:20:30-05:00"), "en");
    expect(html).toMatch(/2:00.PM/);
    expect(html).toContain("<span>days</span>");
  });

  it("antes de montar (sin reloj) no muestra números", () => {
    const html = renderizar(null, "es");
    expect(html).toContain("Faltan");
    expect(html).not.toContain("<span>días</span>");
  });
});
