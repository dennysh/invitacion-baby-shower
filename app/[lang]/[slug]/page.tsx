import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaginaInvitacion } from "@/components/pagina-invitacion";
import { buscarEvento, eventos } from "@/lib/eventos";
import { metaOpenGraph } from "@/lib/meta-open-graph";
import { obtenerRepositorio } from "@/lib/datos";
import { esIdioma } from "@/lib/diccionarios";

export const dynamicParams = false;
export const dynamic = "force-dynamic";

type Params = { lang: string; slug: string };

export function generateStaticParams() {
  return eventos.flatMap((evento) => ["es", "en"].map((lang) => ({ lang, slug: evento.slug })));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!esIdioma(lang)) notFound();
  const evento = buscarEvento(slug);
  if (!evento) notFound();
  return metaOpenGraph(evento, lang);
}

export default async function InvitationPage({ params }: { params: Promise<Params> }) {
  const { lang, slug } = await params;
  if (!esIdioma(lang)) notFound();
  const evento = buscarEvento(slug);
  if (!evento) notFound();
  // La plantilla invitacion-final no muestra muro, encuesta ni revelación: se evita consultarlos.
  if (evento.plantilla === "invitacion-final") return <PaginaInvitacion evento={evento} lang={lang} />;
  const [muro,estado] = await Promise.all([obtenerRepositorio().listarMuro(slug),obtenerRepositorio().estadoRevelacion(slug)]);
  return <PaginaInvitacion evento={evento} lang={lang} muro={muro} estado={estado} />;
}
