"use client";
import { useEffect, useState } from "react";
import { Encuesta } from "./encuesta";
import type { Textos } from "@/lib/diccionarios";
import type { EstadoRevelacion } from "@/lib/datos/tipos";
import { consultarEstadoEvento } from "@/lib/video";
export function EstadoEvento({slug,fecha,inicial,t}:{slug:string;fecha:string;inicial:EstadoRevelacion;t:Textos}) {
 const [estado,setEstado] = useState(inicial);
 useEffect(()=> { if(estado.revealed) { document.documentElement.dataset.reveal = estado.gender; return ()=>{delete document.documentElement.dataset.reveal;}; } },[estado]);
 useEffect(()=> {
  if(estado.revealed) return;
  const controller = new AbortController();
  async function consultar() {
   if(!consultarEstadoEvento(fecha)) return;
   try { const r = await fetch(`/api/eventos/${slug}/estado`,{cache:"no-store",signal:controller.signal}); if(r.ok) { const nuevo = await r.json() as EstadoRevelacion; if(nuevo.revealed) setEstado(nuevo); } } catch {}
  }
  void consultar(); const timer = setInterval(()=>void consultar(),10000);
  return ()=>{controller.abort();clearInterval(timer);};
 },[slug,fecha,estado.revealed]);
 return estado.revealed ? <section className="social reveal-celebration" role="status"><h2>{estado.gender === "boy" ? t.boy : t.girl}</h2><p>{t.correct.replace("{porcentaje}",String(estado.gender === "boy" ? estado.resultado.nino : estado.resultado.nina))}</p><p>{t.pollClosed}</p></section> : <Encuesta slug={slug} t={t}/>;
}
