import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Invitation } from "@/components/invitation";
import { diccionarios } from "@/lib/diccionarios";
import carta from "@/content/eventos/ana-y-leo-carta";
import cajita from "@/content/eventos/ana-y-leo-cajita";

vi.mock("server-only", () => ({}));
vi.mock("next/image", async () => {
  const { createElement } = await import("react");
  return { default: (props: { src: string; alt: string }) => createElement("img", { src: props.src, alt: props.alt }) };
});
vi.mock("@/components/countdown", () => ({ Countdown: () => null }));
vi.mock("@/components/participacion", () => ({ FormularioRsvp: () => null, ListaRegalos: () => null }));

const t = diccionarios.es;

// Escapa el texto como lo hace React en el HTML para poder buscarlo en el marcado.
function html(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderizar(evento: typeof carta) {
  return renderToStaticMarkup(
    <Invitation
      slug={evento.slug}
      lang="es"
      t={t}
      titulo={evento.titulo.es}
      padres={evento.padres}
      plantilla={evento.plantilla}
      fecha={evento.fecha}
      lugar={evento.lugar}
      frase={evento.frase.es}
    />,
  );
}

describe("L4 · la carta sigue renderizando", () => {
  const marcado = renderizar(carta);

  it("tiene el sello táctil con su nombre accesible y la imagen cerrada de carta", () => {
    expect(marcado).toContain(`aria-label="${html(t.openCard)}"`);
    expect(marcado).toContain('src="/assets/carta-cerrada.webp"');
    expect(marcado).toContain(html(t.touchSeal));
  });

  it("empieza cerrada: la hoja interior está oculta para tecnologías de asistencia", () => {
    expect(marcado).toMatch(/class="inside"[^>]*aria-hidden="true"/);
  });

  it("muestra el título, los padres y el botón de confirmar asistencia", () => {
    expect(marcado).toContain(html(carta.titulo.es));
    expect(marcado).toContain(html(carta.padres));
    expect(marcado).toContain(html(t.rsvp));
  });

  it("no usa la plantilla del osito", () => {
    expect(marcado).not.toContain("oso-experience");
    expect(marcado).toContain('class="invitation carta');
  });
});

describe("L4 · la cajita sigue renderizando", () => {
  const marcado = renderizar(cajita);

  it("tiene el lazo táctil con su nombre accesible y la imagen cerrada de cajita", () => {
    expect(marcado).toContain(`aria-label="${html(t.openBox)}"`);
    expect(marcado).toContain('src="/assets/cajita-cerrada.webp"');
    expect(marcado).toContain(html(t.touchBow));
  });

  it("empieza cerrada y con el botón 'Ver invitación'", () => {
    expect(marcado).toMatch(/class="inside"[^>]*aria-hidden="true"/);
    expect(marcado).toContain(html(t.seeInvitation));
  });

  it("no usa la plantilla del osito", () => {
    expect(marcado).not.toContain("oso-experience");
    expect(marcado).toContain('class="invitation cajita');
  });
});
