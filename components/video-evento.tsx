"use client";
import { useEffect, useRef, useState } from "react";
import type { Lang, Textos } from "@/lib/diccionarios";
import { ventanaEvento, youtubeId } from "@/lib/video";
function Embed({id,t,onEnded}:{id:string;t:Textos;onEnded?:()=>void}) {
 const frame = useRef<HTMLIFrameElement>(null);
 useEffect(()=> {
  function mensaje(event: MessageEvent) {
   if(event.origin !== "https://www.youtube-nocookie.com" || event.source !== frame.current?.contentWindow) return;
   try { const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data; if((data.event === "onStateChange" && data.info === 0) || (data.event === "infoDelivery" && data.info?.playerState === 0)) onEnded?.(); } catch {}
  }
  window.addEventListener("message",mensaje); return ()=>window.removeEventListener("message",mensaje);
 },[onEnded]);
 const [activo,setActivo] = useState(false);
 return activo ? <iframe ref={frame} onLoad={()=>frame.current?.contentWindow?.postMessage(JSON.stringify({event:"listening",id}),"https://www.youtube-nocookie.com")} className="video-frame" src={`https://www.youtube-nocookie.com/embed/${id}?rel=0&enablejsapi=1`} title={t.play} allow="encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/> : <button className="video-poster" onClick={()=>setActivo(true)} aria-label={t.play}><span aria-hidden="true">▶</span><span>{t.play}</span></button>;
}
export function VideoEvento({slug,video,live,fecha,lang,t}:{slug:string;video?:string;live?:string;fecha:string;lang:Lang;t:Textos}) {
 const id = youtubeId(video), liveId = youtubeId(live);
 const dialog = useRef<HTMLDialogElement>(null);
 const [abierto,setAbierto] = useState(false);
 const [visto,setVisto] = useState(false);
 const [enVivo,setEnVivo] = useState(false);
 useEffect(()=> { const inicial = setTimeout(()=>{ try { setVisto(Boolean(localStorage.getItem(`eventos:video:${slug}`))); } catch {} setEnVivo(ventanaEvento(fecha).enVivo); },0); const actualizar = ()=>setEnVivo(ventanaEvento(fecha).enVivo); const timer = setInterval(actualizar,30000); return ()=>{clearTimeout(inicial);clearInterval(timer);}; },[slug,fecha]);
 function marcarVisto() { setVisto(true); try { localStorage.setItem(`eventos:video:${slug}`,"visto"); } catch {} }
 function cerrar() { setAbierto(false); marcarVisto(); }
 return <>{id && <section className="social"><button className="dialog-action" onClick={()=>{setAbierto(true);dialog.current?.showModal();}}>{visto ? t.replay : t.presentation}</button><dialog className="video-dialog" ref={dialog} onClose={cerrar} aria-label={t.presentation}><form method="dialog"><button className="dismiss" aria-label={t.closeDialog}>×</button></form>{abierto && <Embed key={String(abierto)} id={id} t={t} onEnded={marcarVisto}/>}</dialog></section>}
 {liveId && <section className="social"><h2>{t.live}</h2>{enVivo ? <Embed id={liveId} t={t}/> : <p>{t.starts} {new Intl.DateTimeFormat(lang,{dateStyle:"long",timeStyle:"short",timeZone:"America/Guayaquil"}).format(new Date(fecha))} (America/Guayaquil)</p>}</section>}</>;
}
