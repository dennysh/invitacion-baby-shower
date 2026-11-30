import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PortadaOso } from "@/components/portada-oso";
import { diccionarios, type Lang } from "@/lib/diccionarios";
import oso from "@/content/eventos/dennys-y-lisbeth";
import { eventoOsitoReal } from "./e09-fixtures";
import { esquemaEvento } from "@/lib/esquema-evento";
import InvitationPage from "@/app/[lang]/[slug]/page";

vi.mock("server-only", () => ({}));
vi.mock("next/image", async () => {
  const { createElement } = await import("react");
  return { default: (props: { src: string; alt: string }) => createElement("img", { src: props.src, alt: props.alt }) };
});

const FECHA = "2026-12-31T14:00:00-05:00";

// La plantilla "oso" ya no es la del evento real (ahora es "osito-real"): se prueba con una copia construida con el esquema.
const osoClasico = esquemaEvento.parse({ ...oso, plantilla: "oso" });

function renderizarPortada(lang: Lang): string {
  return renderToStaticMarkup(
    <PortadaOso
      abierta={false}
      toggle={() => undefined}
      lang={lang}
      t={diccionarios[lang]}
      padres={osoClasico.padres}
      fecha={osoClasico.fecha}
      lugar={osoClasico.lugar}
      saludo={osoClasico.saludo?.[lang]}
      bebe={osoClasico.bebe?.[lang]}
      frase={osoClasico.frase[lang]}
      subfrase={osoClasico.subfrase?.[lang]}
      cierre={osoClasico.cierre?.[lang]}
      titleRef={{ current: null }}
      coverRef={{ current: null }}
    />,
  );
}

// Texto de cada <dd> de la fila de datos (fecha | hora | lugar). Las etiquetas se cambian por espacios.
function datosDeLaFila(html: string): string[] {
  return [...html.matchAll(/<dd>([\s\S]*?)<\/dd>/g)].map((m) => m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

describe("L3 · evento real dennys-y-lisbeth", () => {
  it("tiene fecha 31 de diciembre de 2026 a las 2:00 p. m. (Ecuador), lugar Barrio La Loma y plantilla osito-real", () => {
    expect(oso.fecha).toBe(FECHA);
    expect(oso.lugar).toBe("Barrio La Loma");
    expect(oso.plantilla).toBe("invitacion-final");
    expect(oso.slug).toBe("dennys-y-lisbeth");
    expect(oso.titulo.es).toBe("Baby Shower & Revelación");
    expect(eventoOsitoReal.plantilla).toBe("osito-real");
  });

  it("la plantilla oso sigue dando fecha y lugar con el esquema (evento de prueba)", () => {
    expect(osoClasico.plantilla).toBe("oso");
    const [fecha, hora, lugar] = datosDeLaFila(renderizarPortada("es"));
    expect([fecha, hora, lugar]).toEqual(["31 de diciembre", "2:00 p. m.", "Barrio La Loma"]);
  });

  it("en español muestra 31 de diciembre, 2:00 p. m. y Barrio La Loma", () => {
    const html = renderizarPortada("es");
    expect(html).toContain(`<time dateTime="${FECHA}">`);
    const [fecha, hora, lugar] = datosDeLaFila(html);
    expect(fecha).toBe("31 de diciembre");
    expect(hora).toBe("2:00 p. m.");
    expect(lugar).toBe("Barrio La Loma");
  });

  it("en inglés muestra December 31, 2:00 PM y Barrio La Loma", () => {
    const html = renderizarPortada("en");
    expect(html).toContain(`<time dateTime="${FECHA}">`);
    const [fecha, hora, lugar] = datosDeLaFila(html);
    expect(fecha).toBe("December 31");
    expect(hora).toBe("2:00 PM");
    expect(lugar).toBe("Barrio La Loma");
  });

  it.each(["es", "en"] as const)("/%s/dennys-y-lisbeth entrega el evento con los datos de L3", async (lang) => {
    const elemento = await InvitationPage({ params: Promise.resolve({ lang, slug: "dennys-y-lisbeth" }) });
    expect(elemento.props.lang).toBe(lang);
    expect(elemento.props.evento.slug).toBe("dennys-y-lisbeth");
    expect(elemento.props.evento.fecha).toBe(FECHA);
    expect(elemento.props.evento.lugar).toBe("Barrio La Loma");
  });
});
