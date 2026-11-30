"use client";
import { useEffect, useState, type FormEvent } from "react";
import type { Textos, Lang } from "@/lib/diccionarios";
import type { MetodoPago, RegaloPublico } from "@/lib/datos/tipos";
import { DialogoAporte } from "@/components/aporte";
type Recuerdo = {id:string;token:string;giftId:string;monto:number;correo:string;amazon:string;vence:string};
async function peticion(url:string,body?:unknown) {
 const r=await fetch(url,body===undefined ? {cache:"no-store"} : {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 if(!r.ok) throw new Error("request_failed"); return r.json();
}
export function FormularioRsvp({slug,t}:{slug:string;t:Textos}) {
 const [asiste,setAsiste]=useState(true), [estado,setEstado]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{const timer=setTimeout(()=>{try {if(localStorage.getItem(`rsvp:${slug}`)) setEstado(t.savedRsvp);} catch {}},0);return ()=>clearTimeout(timer);},[slug,t.savedRsvp]);
 async function enviar(e:FormEvent<HTMLFormElement>) {
  e.preventDefault(); const f=new FormData(e.currentTarget);setBusy(true);setEstado("");
  try {await peticion(`/api/eventos/${slug}/rsvp`,{nombre:f.get("nombre"),asiste,acompanantes:asiste ? Number(f.get("acompanantes")):0,mensaje:f.get("mensaje"),website:f.get("website")});setEstado(t.thanks);try{localStorage.setItem(`rsvp:${slug}`,"1");}catch{}} catch{setEstado(t.error);}finally{setBusy(false);}
 }
 return <form className="participation-form" onSubmit={enviar}>
  <label>{t.name}<input name="nombre" required minLength={2} maxLength={80} autoComplete="name"/></label>
  <label>{t.attending}<select value={asiste ? "yes":"no"} onChange={e=>setAsiste(e.target.value==="yes")}><option value="yes">{t.yes}</option><option value="no">{t.no}</option></select></label>
  {asiste && <label>{t.guests}<input name="acompanantes" type="number" min={0} max={10} defaultValue={0} required/></label>}
  <label>{t.message}<textarea name="mensaje" maxLength={280}/></label>
  <label className="honeypot" aria-hidden="true">{t.website}<input name="website" tabIndex={-1} autoComplete="off"/></label>
  <button className="dialog-action" disabled={busy}>{t.send}</button><p role="status">{estado}</p>
 </form>;
}
export function ListaRegalos({slug,lang,t,hideHeading=false}:{slug:string;lang:Lang;t:Textos;hideHeading?:boolean}) {
 const [regalos,setRegalos]=useState<RegaloPublico[]>([]),[demo,setDemo]=useState(false),[reservas,setReservas]=useState<Recuerdo[]>([]),[estado,setEstado]=useState(""),[busy,setBusy]=useState(false);
 // Se declaran después de los anteriores para conservar el orden de estado que asumen las pruebas existentes.
 const [pasarelas,setPasarelas]=useState<MetodoPago[]>([]),[aporte,setAporte]=useState<RegaloPublico|null>(null);
 const clave=`reservas:${slug}`,base=`/api/eventos/${slug}`;
 useEffect(()=>{
  let activo=true;
  async function cargar(){try{const d=await peticion(`${base}/regalos`);if(activo){setRegalos(d.regalos);setDemo(d.modoDemo);setPasarelas(Array.isArray(d.pagos) ? d.pagos : []);}}catch{if(activo)setEstado(t.error);}}
  void cargar();const timer=setInterval(cargar,30000);
  const storageTimer=setTimeout(()=>{try {const datos=JSON.parse(localStorage.getItem(clave) || "[]");if(Array.isArray(datos))setReservas(datos.filter(r=>typeof r.id==="string" && typeof r.token==="string" && typeof r.monto==="number" && typeof r.correo==="string" && Date.parse(r.vence)>Date.now()));}catch{}},0);
  return ()=>{activo=false;clearInterval(timer);clearTimeout(storageTimer);};
 },[base,clave,t.error]);
 function recordar(rs:Recuerdo[]){setReservas(rs);try{localStorage.setItem(clave,JSON.stringify(rs));}catch{setEstado(t.storageError);}}
 async function refrescar(){const d=await peticion(`${base}/regalos`);setRegalos(d.regalos);}
 async function reservar(e:FormEvent<HTMLFormElement>,giftId:string){e.preventDefault();setBusy(true);setEstado("");const nombre=new FormData(e.currentTarget).get("nombre");try{const r=await peticion(`${base}/regalos/${giftId}/reservar`,{nombre});recordar([...reservas.filter(x=>x.giftId!==giftId),{...r,giftId}]);await refrescar();}catch{setEstado(t.error);}finally{setBusy(false);}}
 async function cambiar(r:Recuerdo,accion:string){setBusy(true);setEstado("");try{await peticion(`${base}/reservas/${r.id}/${accion}`,{token:r.token,...(accion === "enviado" ? {lang} : {})});recordar(reservas.filter(x=>x.id!==r.id));await refrescar();}catch{setEstado(t.error);}finally{setBusy(false);}}
 const dinero=(v:number)=>new Intl.NumberFormat(lang,{style:"currency",currency:"USD"}).format(v);
 const progreso=(g:RegaloPublico)=>t.progress.replace("{aportado}",()=>dinero(g.aportado ?? 0)).replace("{total}",()=>dinero(g.precio));
 const estados={disponible:t.available,reservado:t.reserved,"parcialmente financiado":t.partial,completado:t.completed};
 return <section id="regalos" className="gifts" aria-labelledby="gifts-heading"><h2 id="gifts-heading" className={hideHeading ? "sr-only" : undefined}>{t.giftList}</h2>{demo && <p className="demo-note">{t.demo}</p>}<p role="status">{estado}</p>
 <div className="gift-grid">{regalos.map(g=>{const r=reservas.find(r=>r.giftId===g.id);return <article key={g.id} className="gift-card">
  <svg width="44" height="44" viewBox="0 0 44 44" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M6 18h32v8H6zM10 26v14h24V26M22 18v22M22 18C5 18 12 1 19 10l3 8c17 0 10-17 3-8z"/></svg>
  <h3>{g.nombre[lang]}</h3>{g.tipo==="producto" && <p>{new Intl.NumberFormat(lang,{style:"currency",currency:"USD"}).format(g.precio)}</p>}<p>{estados[g.estado]}</p>
  {g.amazon && <a className="gift-link" href={g.amazon} target="_blank" rel="noopener noreferrer">{t.searchAmazon}</a>}
  {g.tipo==="producto" && g.aportado ? <p><progress max={g.precio} value={Math.min(g.aportado,g.precio)} aria-label={progreso(g)}/><span className="progress-text">{progreso(g)}</span></p> : null}
  {g.tipo==="efectivo" ? <button disabled={!pasarelas.length} onClick={()=>setAporte(g)}>{pasarelas.length ? t.contribute : t.soon}</button> : g.estado==="disponible" ? <><form onSubmit={e=>reservar(e,g.id)}><label>{t.name}<input name="nombre" required minLength={2} maxLength={80} autoComplete="name"/></label><button disabled={busy}>{t.reserve}</button></form><button type="button" className="secondary" disabled={!pasarelas.length} onClick={()=>setAporte(g)}>{pasarelas.length ? t.contributePart : t.soon}</button></> : g.estado==="parcialmente financiado" ? <button type="button" disabled={!pasarelas.length} onClick={()=>setAporte(g)}>{pasarelas.length ? t.contributeRest : t.soon}</button> : null}
  {r && g.estado==="reservado" && <div className="reservation"><h4>{t.reservationTitle}</h4><p>{t.instructions}</p><p>{t.amount}: {r.monto.toFixed(2)}</p><p>{r.correo}</p><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(r.correo);setEstado(t.copied);}catch{setEstado(t.error);}}}>{t.copy}</button><a className="gift-link" href="https://www.amazon.com/gift-cards/b?node=2238192011" target="_blank" rel="noopener noreferrer">{t.amazonCard}</a><button disabled={busy} onClick={()=>cambiar(r,"enviado")}>{t.sent}</button><button disabled={busy} onClick={()=>cambiar(r,"cancelar")}>{t.cancel}</button><details><summary>{t.reservationTitle}</summary><code>{r.id}<br/>{r.token}</code></details></div>}
 </article>;})}</div>
 {aporte && <DialogoAporte key={aporte.id} slug={slug} lang={lang} t={t} regalo={aporte} pasarelas={pasarelas} onClose={()=>setAporte(null)} onError={()=>{void refrescar().catch(()=>setEstado(t.error));}}/>}</section>;
}
