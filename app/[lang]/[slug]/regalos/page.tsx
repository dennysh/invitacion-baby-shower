import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PaginaInvitacionFinal } from "@/components/pagina-invitacion-final";
import { ListaRegalos } from "@/components/participacion";
import { buscarEvento, eventos } from "@/lib/eventos";
import { diccionarios, esIdioma } from "@/lib/diccionarios";
import { metaOpenGraph } from "@/lib/meta-open-graph";

export const dynamicParams = false;
export const dynamic = "force-dynamic";
type Params = { lang: string; slug: string };

export function generateStaticParams() {
  return eventos.flatMap(evento => ["es", "en"].map(lang => ({ lang, slug: evento.slug })));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!esIdioma(lang)) notFound();
  const evento = buscarEvento(slug);
  if (!evento) notFound();
  const meta = metaOpenGraph(evento, lang);
  const title = `${diccionarios[lang].giftList} · ${evento.padres}`;
  return { ...meta, title, openGraph: { ...meta.openGraph, title, url: `/${lang}/${slug}/regalos` } };
}

export default async function PaginaRegalos({ params }: { params: Promise<Params> }) {
  const { lang, slug } = await params;
  if (!esIdioma(lang)) notFound();
  const evento = buscarEvento(slug);
  if (!evento) notFound();
  if (evento.plantilla === "invitacion-final") return <PaginaInvitacionFinal evento={evento} lang={lang} inicial="regalos" />;
  const t = diccionarios[lang];
  return <main className={`page gifts-page ${evento.plantilla === "oso" ? "oso-page" : evento.plantilla === "osito-real" ? "real-gifts" : ""}`} lang={lang}>
    <Link className="gift-link" href={`/${lang}/${slug}`}>← {t.returnBack}</Link>
    <h1 className="payment-title">{t.giftList}</h1>
    <p className="gift-hosts">{evento.padres}</p>
    <ListaRegalos slug={slug} lang={lang} t={t} hideHeading />
  </main>;
}
