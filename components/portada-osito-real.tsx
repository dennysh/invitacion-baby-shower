"use client";
/* Las imágenes nativas conservan srcset y no generan estilos inline bajo la CSP. */
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Textos } from "@/lib/diccionarios";

const nombres = ["1-cerrado", "2-abriendose", "3-abierto"];
const sizes = "(max-width: 600px) max(100vw, 75svh), 675px";
const srcset = (nombre: string, formato: string) => [540, 810, 1086].map(w => `/assets/osito-real/${nombre}-${w}.${formato} ${w}w`).join(", ");
const textoTarjeta = "Una dulce espera. Dennys & Lisbeth. Estás invitado. Un bebé en camino. Baby Shower & Revelación. 31 de diciembre, 14:00, Barrio La Loma.";

type Props = {
  abierta: boolean; toggle: (open: boolean) => void; t: Textos; padres: string;
  coverRef: RefObject<HTMLButtonElement | null>;
};
export function PortadaOsitoReal({ abierta, toggle, t, padres, coverRef }: Props) {
  const [fase, setFase] = useState(0);
  const [cargar, setCargar] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    // Dos frames dejan pintar la portada antes de solicitar las otras fotos.
    let segundo = 0;
    const primero = requestAnimationFrame(() => { segundo = requestAnimationFrame(() => setCargar(true)); });
    return () => { window.cancelAnimationFrame?.(primero); window.cancelAnimationFrame?.(segundo); timers.current.forEach(clearTimeout); };
  }, []);
  function abrir() {
    if (fase !== 0) return;
    setCargar(true);
    const reducida = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    setFase(1);
    if (!reducida) timers.current.push(setTimeout(() => setFase(2), 800));
    timers.current.push(setTimeout(() => setFase(3), reducida ? 50 : 1500));
    timers.current.push(setTimeout(() => {
      toggle(true);
    }, reducida ? 750 : 2200));
  }
  function repetir() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    toggle(false);
    setFase(0);
    requestAnimationFrame(() => coverRef.current?.focus({ preventScroll: true }));
  }
  return <div className={`real-stage real-phase-${fase} ${abierta ? "real-open" : ""}`}>
    {nombres.map((nombre, i) => (i === 0 || cargar) && <div key={nombre} className={`real-photo real-photo-${i}`} aria-hidden={i === 1 || (i === 0 ? fase !== 0 : !abierta)}><picture>
      <source type="image/avif" srcSet={srcset(nombre, "avif")} sizes={sizes}/>
      <img src={`/assets/osito-real/${nombre}-810.webp`} srcSet={srcset(nombre, "webp")} sizes={sizes} width={1086} height={1448} alt={i === 2 ? textoTarjeta : i === 0 ? t.realClosedAlt : t.realOpeningAlt} fetchPriority={i === 0 ? "high" : "low"} loading="eager" decoding="async"/>
    </picture></div>)}
    <div className="real-heading" hidden={fase !== 0}>
      <p>{t.realEyebrow}</p><h1>{padres.replace(/\s+y\s/, " & ")} <span aria-hidden="true">♥</span></h1>
    </div>
    <span className="real-seal-glow" aria-hidden="true"/>
    <button className="real-envelope" type="button" aria-label={t.bearEnvelope} aria-expanded={abierta} aria-controls="real-details" onClick={abrir} hidden={fase !== 0}/>
    <div className="real-prompt" hidden={fase !== 0}>
      <button ref={coverRef} type="button" onClick={abrir} aria-expanded={abierta} aria-controls="real-details">{t.realOpen}</button>
      <p>{t.realHint}</p>
    </div>
    <button className="real-replay" type="button" hidden={!abierta} onClick={repetir}>{t.realReplay}</button>
    <p className="sr-only" role="status">{fase > 0 && !abierta ? t.realOpening : ""}</p>
  </div>;
}
