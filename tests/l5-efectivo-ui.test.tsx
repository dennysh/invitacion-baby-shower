import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ListaRegalos } from "@/components/participacion";
import { diccionarios } from "@/lib/diccionarios";
import type { RegaloPublico } from "@/lib/datos/tipos";
import { CARTA, regalo } from "./soporte-regalos";

// Simulación de estado: ListaRegalos declara useState en este orden: regalos, demo, reservas, estado, busy.
const ui = vi.hoisted(() => ({ regalos: [] as RegaloPublico[], llamadas: 0 }));
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: (inicial: unknown) => {
    const indice = ui.llamadas++;
    return [indice === 0 ? ui.regalos : indice === 1 ? true : inicial, () => undefined];
  },
  useEffect: () => undefined,
}));

const t = diccionarios.es;

function tarjetas(html: string): string[] {
  return html.split("<article").slice(1);
}

describe("L5 · la lista pública nunca completa ni tacha el efectivo", () => {
  beforeEach(() => {
    ui.llamadas = 0;
    ui.regalos = [
      { ...regalo("panales"), estado: "completado" },
      { ...regalo("aporte"), estado: "disponible" },
    ];
  });

  it("el efectivo se muestra como disponible, sin Completado ni tachado", () => {
    const html = renderToStaticMarkup(<ListaRegalos slug={CARTA} lang="es" t={t} />);
    const [panales, efectivo] = tarjetas(html);

    // Control: el regalo de producto completado sí se muestra como completado.
    expect(panales).toContain(t.completed);

    expect(efectivo).toContain(regalo("aporte").nombre.es);
    expect(efectivo).toContain(t.available);
    expect(efectivo).not.toContain(t.completed);
    expect(efectivo).toContain(t.soon);
    expect(efectivo).toMatch(/<button[^>]*disabled/);
  });

  it("ninguna tarjeta usa tachado", () => {
    const html = renderToStaticMarkup(<ListaRegalos slug={CARTA} lang="es" t={t} />);
    expect(html).not.toMatch(/line-through|text-decoration|<s[ >]|<del[ >]/);
  });
});
