import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PasarelaSimulada } from "@/components/pasarela-simulada";
import { obtenerRepositorio } from "@/lib/datos";
import { diccionarios, esIdioma } from "@/lib/diccionarios";
import { modoSimulada } from "@/lib/pagos/config";
import { pasarelaSimulada } from "@/lib/pagos/simulada";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** "Pasarela de prueba": solo existe con PAYMENTS_PROVIDER=simulada y fuera de producción. */
export default async function PaginaPasarelaSimulada({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!esIdioma(lang) || !modoSimulada() || !pasarelaSimulada.disponible() || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const pago = await obtenerRepositorio().obtenerPago(id);
  if (!pago || pago.status !== "pending") notFound();
  const t = diccionarios[lang];
  const monto = new Intl.NumberFormat(lang, { style: "currency", currency: pago.currency }).format(pago.amount);
  return <main className="page" lang={lang}><h1 className="payment-title">{t.simTitle}</h1><PasarelaSimulada id={pago.id} slug={pago.event_slug} lang={lang} t={t} monto={monto} /></main>;
}
