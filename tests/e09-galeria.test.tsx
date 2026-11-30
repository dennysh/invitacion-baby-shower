import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { createRef } from "react";
import { describe, expect, it } from "vitest";
import { datosInvitacionFinal } from "@/components/pagina-invitacion-final";
import { PanelGaleria } from "@/components/invitacion-final/panel-galeria";
import evento from "@/content/eventos/dennys-y-lisbeth";
import { esquemaEvento } from "@/lib/esquema-evento";

const root = path.resolve(import.meta.dirname, "..");
const source = (file: string) => readFileSync(path.join(root, file), "utf8");
const finalSource = source("components/invitacion-final/invitacion-final.tsx");
const regalosSource = source("components/invitacion-final/panel-regalos.tsx");

function panelGaleria(lang: "es" | "en", datos = datosInvitacionFinal(evento, lang, "invitacion")) {
  return renderToStaticMarkup(<PanelGaleria datos={datos} activo onCerrar={() => {}} onSugerencias={() => {}} refCerrar={createRef<HTMLButtonElement>()} refSugerencias={createRef<HTMLButtonElement>()} />);
}

describe("E09 · galería Nuestra dulce espera", () => {
  it.each([
    ["es", "Nuestra dulce espera"],
    ["en", "Our sweet wait"],
  ] as const)("ofrece el tercer control y el panel accesible en %s", (lang, titulo) => {
    const datos = datosInvitacionFinal(evento, lang, "regalos");
    expect(finalSource).toContain('id="galleryFromInvite"');
    expect(finalSource).toContain("onClick={abrirGaleria}");
    expect(datos.dic.galTitulo).toBe(titulo);
    const html = panelGaleria(lang, datos);
    expect(html).toContain('role="dialog" aria-modal="true" aria-labelledby="galleryTitle"');
    expect(datos.dic.galTitulo).toBe(titulo);
    expect(datos.galeria).toHaveLength(3);
    expect(html).toContain(titulo.replace("&", "&amp;"));
  });

  it("incluye pies y marcadores localizados por defecto; usa placeholder cuando falta imagen", () => {
    const es = datosInvitacionFinal(evento, "es", "invitacion");
    const en = datosInvitacionFinal(evento, "en", "invitacion");
    expect(es.galeria.map((f) => f.pie)).toEqual([
      "Un primer vistazo a nuestro bebé", "Dennys y Lisbeth en esta espera", "Momentos para recordar",
    ]);
    expect(en.galeria.map((f) => f.pie)).toEqual([
      "A first glimpse of our baby", "Dennys & Lisbeth during this wait", "Moments to remember",
    ]);
    const html = panelGaleria("es", es);
    expect(html).toContain("memory-placeholder");
    expect(html).not.toContain('class="memory-photo"');
  });

  it("admite imagen opcional y produce img con carga diferida al estar configurada", () => {
    const conFoto = esquemaEvento.parse({ ...evento, galeria: [{ imagen: "/assets/invitacion-final/galeria/01", pie: { es: "Foto uno", en: "Photo one" } }] });
    const html = panelGaleria("en", datosInvitacionFinal(conFoto, "en", "invitacion"));
    expect(html).toContain('src="/assets/invitacion-final/galeria/01-960.webp"');
    expect(html).toContain('alt="Photo one" loading="lazy"');
  });

  it.each(["https://example.com/foto", "assets/foto", "/images/foto", "/assets/../secret", "/assets/foto?x=1"])(
    "rechaza la ruta de imagen inválida %s", (imagen) => {
      const resultado = esquemaEvento.safeParse({ ...evento, galeria: [{ imagen, pie: { es: "Foto", en: "Photo" } }] });
      expect(resultado.success).toBe(false);
    },
  );

  it("Esc cierra la galería y devuelve el foco al enlace que la abrió", () => {
    expect(finalSource).toContain('if (actual === "gallery") cerrarGaleria()');
    expect(finalSource).toContain("function cerrarGaleria() { setPanel(null); aFoco(galeriaDesdeInvitacion.current ?? rsvpAbrir.current); }");
    expect(finalSource).toContain('window.addEventListener("keydown", tecla)');
  });

  it("la hoja de reserva atrapa Tab, hace inerte el panel de fondo y se cierra con Esc", () => {
    expect(regalosSource).toContain('panel?.setAttribute("inert", "")');
    expect(regalosSource).toContain('panel?.removeAttribute("inert")');
    expect(regalosSource).toContain('if (e.key === "Escape")');
    expect(regalosSource).toContain('if (e.key !== "Tab" || !h) return');
    expect(regalosSource).toContain("e.shiftKey && actual === primero");
    expect(regalosSource).toContain("!e.shiftKey && actual === ultimo");
    expect(regalosSource).toContain('window.addEventListener("keydown", tecla, true)');
  });
});
