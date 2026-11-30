import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import Home from "@/app/page";
import InvitationPage, { generateMetadata, generateStaticParams } from "@/app/[lang]/[slug]/page";
import IdiomaLayout from "@/app/[lang]/layout";
import { eventos } from "@/lib/eventos";

vi.mock("next/font/google", () => ({
  Baskervville: () => ({ variable: "font-baskervville" }),
  Source_Sans_3: () => ({ variable: "font-source-sans" }),
}));
vi.mock("next/font/local", () => ({
  default: () => ({ variable: "font-local" }),
}));

const origen = "http://localhost:3000";

function peticion(ruta: string) {
  return proxy(new NextRequest(`${origen}${ruta}`));
}

function destinoRedireccion(respuesta: Response): string {
  expect(respuesta.status).toBeGreaterThanOrEqual(300);
  expect(respuesta.status).toBeLessThan(400);
  return new URL(respuesta.headers.get("location") ?? "", origen).pathname;
}

function esSiguiente(respuesta: Response): boolean {
  return respuesta.headers.get("x-middleware-next") === "1";
}

function digestDe(error: unknown): string {
  return typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : "";
}

async function capturarError(promesa: Promise<unknown>): Promise<string> {
  try {
    await promesa;
  } catch (error) {
    return digestDe(error);
  }
  return "";
}

describe("rutas: redirección sin idioma (L5)", () => {
  it.each(eventos.map((e) => e.slug))("/%s redirige a /es/%s", (slug) => {
    expect(destinoRedireccion(peticion(`/${slug}`))).toBe(`/es/${slug}`);
  });

  it("la raíz no se redirige en el proxy (la página de inicio redirige)", () => {
    expect(esSiguiente(peticion("/"))).toBe(true);
  });

  it.each(["/favicon.ico", "/imagen.jpg", "/archivo.json", "/carpeta/archivo.css"])("no redirige archivos con extensión: %s", (ruta) => {
    expect(esSiguiente(peticion(ruta))).toBe(true);
  });

  it("las rutas con idioma pasan sin redirección", () => {
    expect(esSiguiente(peticion("/es/ana-y-leo-carta"))).toBe(true);
    expect(esSiguiente(peticion("/en/ana-y-leo-cajita"))).toBe(true);
    expect(esSiguiente(peticion("/es"))).toBe(true);
    expect(esSiguiente(peticion("/en"))).toBe(true);
  });

  it.each(["es", "en"] as const)("el layout define html lang=%s", async (lang) => {
    const elemento = await IdiomaLayout({ children: "contenido", params: Promise.resolve({ lang }) });
    expect(elemento.props.lang).toBe(lang);
  });

  it("la página de inicio redirige al evento dennys-y-lisbeth en español", () => {
    let digest = "";
    try {
      Home();
    } catch (error) {
      digest = digestDe(error);
    }
    expect(digest).toContain("/es/dennys-y-lisbeth");
  });
});

describe("rutas: es/en válidos y 404 (L5)", () => {
  it("genera las cuatro combinaciones idioma × slug", () => {
    const combinaciones = generateStaticParams().map((p) => `${p.lang}/${p.slug}`).sort();
    const esperadas = eventos.flatMap((e) => ["en", "es"].map((l) => `${l}/${e.slug}`)).sort();
    expect(combinaciones).toEqual(esperadas);
  });

  for (const evento of eventos) {
    for (const lang of ["es", "en"]) {
      it(`/${lang}/${evento.slug} renderiza la invitación en ${lang}`, async () => {
        const elemento = await InvitationPage({ params: Promise.resolve({ lang, slug: evento.slug }) });
        expect(elemento.props.lang).toBe(lang);
        expect(elemento.props.evento.slug).toBe(evento.slug);
      });

      it(`/${lang}/${evento.slug} genera metadatos Open Graph en ${lang}`, async () => {
        const meta = await generateMetadata({ params: Promise.resolve({ lang, slug: evento.slug }) });
        expect(meta.openGraph?.locale).toBe(lang === "es" ? "es_EC" : "en_US");
        expect(meta.title).toBeTruthy();
      });
    }
  }

  it("slug inexistente devuelve 404", async () => {
    const digest = await capturarError(InvitationPage({ params: Promise.resolve({ lang: "es", slug: "no-existe" }) }));
    expect(digest).toContain("404");
  });

  it("slug inexistente en inglés devuelve 404", async () => {
    const digest = await capturarError(InvitationPage({ params: Promise.resolve({ lang: "en", slug: "no-existe" }) }));
    expect(digest).toContain("404");
  });

  it("idioma inexistente devuelve 404 (criterio L5)", async () => {
    const digest = await capturarError(InvitationPage({ params: Promise.resolve({ lang: "fr", slug: "ana-y-leo-carta" }) }));
    expect(digest).toContain("404");
  });
});
