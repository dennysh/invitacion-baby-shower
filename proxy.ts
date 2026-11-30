import { NextRequest, NextResponse } from "next/server";
import { esIdioma } from "./lib/diccionarios";
import { aplicarCabecerasSeguridad } from "./lib/cabeceras-seguridad";

export function proxy(request: NextRequest) {
  const slug = request.nextUrl.pathname.slice(1);
  // Solo un segmento sin extensión (no /favicon.ico ni archivos) y sin idioma explícito.
  const esArchivo = /\.[a-z0-9]+$/i.test(slug);
  if (slug && !slug.includes("/") && !esArchivo && !esIdioma(slug)) {
    return NextResponse.redirect(new URL(`/es/${slug}`, request.url));
  }
  const response = NextResponse.next();
  if (/^\/(es|en)\/[^/]+(?:\/revelar)?\/?$/.test(request.nextUrl.pathname)) {
    response.headers.set("Cache-Control","no-store");
  }
  if (request.nextUrl.pathname.endsWith("/revelar")) {
    aplicarCabecerasSeguridad(response.headers);
    response.headers.set("Cache-Control","no-store");
    response.headers.set("X-Robots-Tag","noindex, nofollow");
  }
  return response;
}

export const config = { matcher: ["/:path*"] };
