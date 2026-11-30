import type { Evento } from "@/lib/esquema-evento";
import { diccionarios, type Lang } from "@/lib/diccionarios";

const BASE_POR_DEFECTO = "http://localhost:3000";

export function metaOpenGraph(evento: Evento, lang: Lang) {
  const base = process.env.NEXT_PUBLIC_SITE_URL || BASE_POR_DEFECTO;
  const padres = lang === "en" ? evento.padres.replace(/\s+y\s/, " and ") : evento.padres;
  const titulo = (evento.plantilla === "oso" || evento.plantilla === "osito-real" || evento.plantilla === "invitacion-final") ? `${evento.titulo[lang]} · ${padres}` : `${diccionarios[lang].ogTitulo} ${padres}`;
  const pagina = new URL(`/${lang}/${evento.slug}`, base).toString();
  const image = new URL(`/og/${evento.plantilla}.jpg`, base).toString();
  return {
    metadataBase: new URL(base),
    title: titulo,
    description: evento.frase[lang],
    openGraph: {
      title: titulo,
      description: evento.frase[lang],
      type: "website",
      url: pagina,
      locale: lang === "es" ? "es_EC" : "en_US",
      images: [{ url: image, width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image" as const, images: [image] },
  };
}
