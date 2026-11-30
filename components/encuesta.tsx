"use client";
import { useRef, useState } from "react";
import type { Textos } from "@/lib/diccionarios";
type Resultado = {nino:number;nina:number;total:number};
export function Encuesta({slug,t}:{slug:string;t:Textos}) {
 const [resultado,setResultado] = useState<Resultado | null>(null);
 const [seleccion,setSeleccion] = useState<string | null>(null);
 const [ocupado,setOcupado] = useState(false);
 const [error,setError] = useState("");
 const dispositivo = useRef<string | null>(null);
 async function votar(guess: "nino" | "nina") {
  if (ocupado) return;
  setOcupado(true); setError("");
  try {
   if (!dispositivo.current) {
    const guardado = localStorage.getItem("eventos:deviceId");
    dispositivo.current = guardado && /^[A-Za-z0-9_-]{16,64}$/.test(guardado) ? guardado : crypto.randomUUID();
    localStorage.setItem("eventos:deviceId",dispositivo.current);
   }
   const respuesta = await fetch(`/api/eventos/${slug}/encuesta`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({guess,deviceId:dispositivo.current})});
   if (respuesta.status === 409) { setError(t.pollClosed); return; }
   if (!respuesta.ok) throw new Error("request_failed");
   setResultado(await respuesta.json()); setSeleccion(guess);
  } catch { setError(t.error); } finally { setOcupado(false); }
 }
 return <section id="encuesta" className="social" aria-labelledby="poll-heading">
  <h2 id="poll-heading">{t.poll}</h2><p>{t.pollHint}</p>
  <div className="poll-options">{(["nino","nina"] as const).map(g => <button type="button" key={g} aria-pressed={seleccion===g} aria-disabled={ocupado} onClick={()=>votar(g)}>{g==="nino" ? t.boy : t.girl}</button>)}</div>
  <div role="status" aria-live="polite">{resultado && <p>{t.boy}: {resultado.nino}% · {t.girl}: {resultado.nina}%<br/>{t.votes}: {resultado.total}</p>}{error && <p>{error}</p>}</div>
 </section>;
}
