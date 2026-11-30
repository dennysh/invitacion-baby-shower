"use client";
import { useEffect, useRef, useState } from "react";
import type { Textos } from "@/lib/diccionarios";
export function Revelador({slug,t}:{slug:string;t:Textos}) {
 const [token,setToken] = useState("");
 const [mensaje,setMensaje] = useState("");
 const [ocupado,setOcupado] = useState(false);
 const form = useRef<HTMLFormElement>(null);
 const dialog = useRef<HTMLDialogElement>(null);
 const cancelar = useRef<HTMLButtonElement>(null);
 useEffect(()=> { const fragmento = window.location.hash.slice(1); if(fragmento) { history.replaceState(null,"",window.location.pathname); const timer = setTimeout(()=>setToken(fragmento),0); return ()=>clearTimeout(timer); } },[]);
 async function enviar(accion: "guardar" | "revelar") {
  setOcupado(true); setMensaje("");
  const gender = new FormData(form.current!).get("gender");
  try {
   const r = await fetch(`/api/eventos/${slug}/revelar`,{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","X-Reveal-Token":token},body:JSON.stringify(accion === "guardar" ? {accion,gender} : {accion})});
   if(!r.ok) throw new Error();
   form.current?.reset(); setMensaje(t.saved);
  } catch { setMensaje(t.error); } finally { setOcupado(false); dialog.current?.close(); }
 }
 return <main className="page"><h1>{t.revealTitle}</h1><form ref={form} className="participation-form" onSubmit={e=>{e.preventDefault(); void enviar("guardar");}}>
  <label>{t.token}<input type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} required maxLength={256}/></label>
  <label>{t.poll}<select name="gender" required defaultValue=""><option value="" disabled>—</option><option value="boy">{t.boy}</option><option value="girl">{t.girl}</option></select></label>
  <button className="dialog-action" disabled={ocupado}>{t.saveGender}</button>
 </form><p role="status">{mensaje}</p><button className="dialog-action" disabled={ocupado || !token} onClick={()=>{dialog.current?.showModal(); cancelar.current?.focus();}}>{t.revealNow}</button>
 <dialog ref={dialog} aria-labelledby="confirm-reveal"><h2 id="confirm-reveal">{t.confirmReveal}</h2><button className="dialog-action" disabled={ocupado} onClick={()=>void enviar("revelar")}>{t.revealNow}</button><form method="dialog"><button ref={cancelar} className="dialog-action" autoFocus>{t.cancelReveal}</button></form></dialog></main>;
}
