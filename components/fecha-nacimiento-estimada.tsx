"use client";
import { useEffect, useState } from "react";
import type { Lang, Textos } from "@/lib/diccionarios";
import { diasHastaFechaEstimada } from "@/lib/cuenta-regresiva";

export function FechaNacimientoEstimada({ fecha, lang, t }: { fecha: string; lang: Lang; t: Textos }) {
  const [dias, setDias] = useState<number | null>(null);
  useEffect(() => {
    const actualizar = () => setDias(diasHastaFechaEstimada(fecha, Date.now()));
    actualizar();
    const timer = window.setInterval(actualizar, 60000);
    return () => window.clearInterval(timer);
  }, [fecha]);
  const bonita = new Intl.DateTimeFormat(lang === "es" ? "es-EC" : "en-US", {
    dateStyle: "long", timeZone: "America/Guayaquil",
  }).format(new Date(`${fecha}T00:00:00-05:00`));
  return <section className="due-date" aria-label={t.dueDate}>
    <p><strong>{t.dueDate}: <time dateTime={fecha}>{bonita}</time></strong></p>
    <p>{t.dueApproximate}</p>
    {dias !== null && <p>{dias === 1 ? t.dueDayOne : dias > 1 ? t.dueDays.replace("{dias}", String(dias)) : t.dueReached}</p>}
  </section>;
}
