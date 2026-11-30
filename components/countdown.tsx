"use client";
import { useEffect, useState } from "react";
import type { Lang, Textos } from "@/lib/diccionarios";
import { calcularCuentaRegresiva } from "@/lib/cuenta-regresiva";

export function Countdown({ fecha, lugar, lang, t }: { fecha: string; lugar?: string; lang: Lang; t: Textos }) {
  const [ahora, setAhora] = useState<number | null>(null);
  useEffect(() => { const update = () => setAhora(Date.now()); update(); const timer = window.setInterval(update, 1000); return () => window.clearInterval(timer); }, []);
  const fechaBonita = new Intl.DateTimeFormat(lang === "es" ? "es-EC" : "en-US", { dateStyle: "long", timeStyle: "short", timeZone: "America/Guayaquil" }).format(new Date(fecha));
  const counter = ahora === null ? null : calcularCuentaRegresiva(fecha, ahora);
  // aria-live solo en el encabezado: cambia una vez (al llegar a cero), no cada segundo.
  return <section className="countdown"><h2 aria-live="polite">{counter?.terminada ? t.today : t.countdown}</h2>{counter && !counter.terminada && <div className="numbers">{([[counter.dias,t.days],[counter.horas,t.hours],[counter.minutos,t.minutes],[counter.segundos,t.seconds]] as const).map(([value,label]) => <div className="number" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>}<div className="event-details"><p>{t.date}: {fechaBonita}</p>{lugar && <p>{t.place}: {lugar}</p>}</div></section>;
}
