"use client";
/* eslint-disable @next/next/no-img-element -- imagen local del QR; next.config usa images.unoptimized y la CSP no admite estilos inline */
import { useEffect, useRef, useState } from "react";
import { llenar, type DiccionarioInvitacionFinal } from "@/lib/diccionario-invitacion-final";
import type { DatosInvitacionFinal, DatosTransferencia } from "./tipos";

/** Copia al portapapeles y avisa del resultado (sin innerHTML; el texto se muestra siempre como texto). */
export function useCopiar() {
  const [estado, setEstado] = useState<"" | "ok" | "error">("");
  async function copiar(texto: string) {
    try { await navigator.clipboard.writeText(texto); setEstado("ok"); } catch { setEstado("error"); }
  }
  return { estado, copiar };
}
export function AvisoCopia({ estado, dic }: { estado: "" | "ok" | "error"; dic: DiccionarioInvitacionFinal }) {
  return <span className="gift-copy-status" role="status">{estado === "ok" ? dic.copiado : estado === "error" ? dic.copiarError : ""}</span>;
}

type Props = { datos: DatosInvitacionFinal; onCerrar: () => void };

/** Contenido de la hoja "Aporte para el bebé": Deuna QR → Transferencia → PayPal → PayPhone; las opciones sin datos no aparecen. */
export function HojaAporte({ datos, onCerrar }: Props) {
  const { dic, lang, slug } = datos;
  const a = datos.aportes;
  const [ampliado, setAmpliado] = useState(false);
  const [transf, setTransf] = useState<DatosTransferencia | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(false);
  const copia = useCopiar();
  const refDatos = useRef<HTMLDListElement>(null);
  useEffect(() => { if (transf) refDatos.current?.focus({ preventScroll: true }); }, [transf]);

  async function mostrar() {
    setCargando(true); setError(false);
    try {
      const r = await fetch(`/api/eventos/${slug}/aportes/transferencia`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.transferencia) throw new Error("transferencia");
      setTransf(d.transferencia as DatosTransferencia);
    } catch { setError(true); }
    finally { setCargando(false); }
  }
  const textoTransf = transf ? [
    `${dic.aporteBanco}: ${transf.banco}`, `${dic.aporteTipo}: ${transf.tipo[lang]}`, `${dic.aporteNumero}: ${transf.numero}`,
    `${dic.aporteTitular}: ${transf.titular}`, ...(transf.cedula ? [`${dic.aporteCedula}: ${transf.cedula}`] : []),
  ].join("\n") : "";

  return <div>
    <h2 id="giftSheetTitle">{dic.aporteTitulo}</h2>
    <p>{dic.aporteIntro}</p>
    {a?.deuna && <section className="gift-option" aria-label={dic.aporteDeuna}>
      <h3>{dic.aporteDeuna}</h3>
      <button type="button" className="gift-qr-toggle" aria-expanded={ampliado} aria-label={`${dic.aporteDeunaAlt}. ${ampliado ? dic.aporteReducir : dic.aporteAmpliar}`} onClick={() => setAmpliado((v) => !v)}>
        <img className={ampliado ? "gift-qr gift-qr-grande" : "gift-qr"} src={a.deuna.qr} width={774} height={771} alt={dic.aporteDeunaAlt} />
      </button>
      {a.deuna.telefono && <p className="gift-option-note">{llenar(dic.aporteDeunaTel, { tel: a.deuna.telefono })}</p>}
    </section>}
    {a?.transferencia && <section className="gift-option" aria-label={dic.aporteTransf}>
      <h3>{dic.aporteTransf}</h3>
      <p className="gift-visually-hidden" aria-live="polite">{transf ? dic.aporteDatosMostrados : ""}</p>
      {!transf ? <>
        <button type="button" className="gift-return-sheet" disabled={cargando} onClick={mostrar}>{cargando ? dic.aporteCargando : dic.aporteMostrar}</button>
        <p className="rsvp-error" role="alert">{error ? dic.aporteErrorDatos : ""}</p>
      </> : <>
        <dl ref={refDatos} tabIndex={-1} className="gift-data">
          <div><dt>{dic.aporteBanco}</dt><dd>{transf.banco}</dd></div>
          <div><dt>{dic.aporteTipo}</dt><dd>{transf.tipo[lang]}</dd></div>
          <div><dt>{dic.aporteNumero}</dt><dd>{transf.numero}</dd></div>
          <div><dt>{dic.aporteTitular}</dt><dd>{transf.titular}</dd></div>
          {transf.cedula && <div><dt>{dic.aporteCedula}</dt><dd>{transf.cedula}</dd></div>}
        </dl>
        <button type="button" className="gift-return-sheet" onClick={() => void copia.copiar(textoTransf)}>{dic.aporteCopiar}</button>
        <AvisoCopia estado={copia.estado} dic={dic} />
      </>}
    </section>}
    {a?.paypal && <section className="gift-option" aria-label={dic.aportePaypal}>
      <h3>{dic.aportePaypal}</h3>
      <a className="gift-explore" href={a.paypal} target="_blank" rel="noopener noreferrer">{dic.aportePaypalIr}<span className="gift-visually-hidden"> {dic.tiendaNueva}</span></a>
    </section>}
    {a?.payphone && <section className="gift-option" aria-label={dic.aportePayphone}>
      <h3>{dic.aportePayphone}</h3>
      <a className="gift-explore" href={a.payphone} target="_blank" rel="noopener noreferrer">{dic.aportePayphoneIr}<span className="gift-visually-hidden"> {dic.tiendaNueva}</span></a>
    </section>}
    <p className="gift-option-note">{dic.aporteNota}</p>
    <div className="gift-sheet-stack">
      <button className="gift-return-sheet" type="button" onClick={onCerrar}>{dic.resCerrar}</button>
    </div>
  </div>;
}
