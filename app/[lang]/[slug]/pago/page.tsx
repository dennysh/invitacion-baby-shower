import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EstadoPago } from "@/components/estado-pago";
import { diccionarios, esIdioma } from "@/lib/diccionarios";
import { buscarEvento } from "@/lib/eventos";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

type Params = { lang: string; slug: string };

/** Página de retorno de la pasarela: "Estamos confirmando tu pago…" y sondeo del estado real. */
export default async function PaginaPago({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ id?: string }> }) {
  const { lang, slug } = await params;
  const { id } = await searchParams;
  if (!esIdioma(lang) || !buscarEvento(slug) || !id || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const t = diccionarios[lang];
  return <main className="page" lang={lang}><h1 className="payment-title">{t.payTitle}</h1><EstadoPago id={id} slug={slug} lang={lang} t={t} /></main>;
}
