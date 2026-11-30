"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Lang, Textos } from "@/lib/diccionarios";
import type { MetodoPago, RegaloPublico } from "@/lib/datos/tipos";

// Mismos límites que el servidor (lib/datos/tipos.ts); el servidor es quien manda.
const EFECTIVO = { min: 5, max: 2000 };
const moneda = (lang: Lang, v: number) => new Intl.NumberFormat(lang, { style: "currency", currency: "USD" }).format(v);
const reemplazar = (texto: string, valores: Record<string, string>) => Object.entries(valores).reduce((s, [k, v]) => s.replace(`{${k}}`, () => v), texto);
/** Solo se navega a rutas propias o a https; nada de esquemas raros ni URLs relativas al protocolo. */
const destinoSeguro = (url: unknown): url is string => typeof url === "string" && (/^\/(?!\/)/.test(url) || /^https:\/\//.test(url));

export function DialogoAporte({ slug, lang, t, regalo, pasarelas, onClose, onError }: { slug: string; lang: Lang; t: Textos; regalo: RegaloPublico; pasarelas: MetodoPago[]; onClose: () => void; onError: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const producto = regalo.tipo === "producto";
  const falta = producto ? Math.max(0, Math.round((regalo.precio - (regalo.aportado ?? 0)) * 100) / 100) : 0;
  const maximo = producto ? falta : EFECTIVO.max, minimo = producto ? Math.min(1, falta) : EFECTIVO.min;
  const sugeridos = (producto ? [10, 20, 50].filter(v => v < falta) : [10, 20, 50, 100]);
  const [monto, setMonto] = useState(String(producto ? falta : 20));
  const [proveedor, setProveedor] = useState<MetodoPago | "">(pasarelas[0] ?? "");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  useEffect(() => { const d = dialogo.current; if (d && !d.open) d.showModal(); }, []);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!proveedor) return;
    setOcupado(true); setAviso("");
    const mensaje = String(f.get("mensaje") ?? "").trim();
    try {
      const r = await fetch(`/api/eventos/${slug}/pagos`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gift_id: regalo.id, nombre: f.get("nombre"), monto: Number(monto), ...(mensaje ? { mensaje } : {}), proveedor, lang, website: f.get("website") }),
      });
      const datos = await r.json().catch(() => ({}));
      if (r.ok && destinoSeguro(datos.urlPago)) { window.location.assign(datos.urlPago); return; }
      if (r.status === 409) { setAviso(t.payErrorUnavailable); onError(); }
      else setAviso(r.status === 502 || r.status === 503 ? t.payErrorProvider : t.payErrorInput);
    } catch { setAviso(t.payErrorProvider); }
    setOcupado(false);
  }

  const opciones: { id: MetodoPago; nombre: string; ayuda: string }[] = [
    { id: "paypal", nombre: t.payPaypal, ayuda: t.payPaypalHint },
    { id: "payphone", nombre: t.payPhone, ayuda: t.payPhoneHint },
  ];
  return <dialog ref={dialogo} className="pay-dialog" aria-labelledby="pay-heading" onClose={onClose}>
    <form method="dialog"><button className="dismiss" aria-label={t.closeDialog}>×</button></form>
    <h2 id="pay-heading" tabIndex={-1}>{t.payTitle}</h2>
    <p>{regalo.nombre[lang]}</p>
    <form className="participation-form" onSubmit={enviar}>
      <label>{t.name}<input name="nombre" required minLength={2} maxLength={80} autoComplete="name" /></label>
      <label>{t.payAmount}<input name="monto" type="number" inputMode="decimal" step="0.01" min={minimo} max={maximo} required value={monto} onChange={e => setMonto(e.target.value)} aria-describedby="pay-limits" /></label>
      <p id="pay-limits" className="pay-hint">{producto ? reemplazar(t.payLimitsRest, { max: moneda(lang, maximo) }) : reemplazar(t.payLimits, { min: moneda(lang, EFECTIVO.min), max: moneda(lang, EFECTIVO.max) })}</p>
      <div role="group" aria-label={t.suggested} className="pay-shortcuts">
        {producto && <button type="button" onClick={() => setMonto(String(falta))}>{reemplazar(t.payRest, { monto: moneda(lang, falta) })}</button>}
        {sugeridos.map(v => <button key={v} type="button" onClick={() => setMonto(String(v))}>{moneda(lang, v)}</button>)}
      </div>
      <label>{t.message}<textarea name="mensaje" maxLength={280} /></label>
      <fieldset className="pay-method"><legend>{t.payMethod}</legend>
        {opciones.map(o => { const activo = pasarelas.includes(o.id); return <label key={o.id} className={activo ? "" : "pay-off"}>
          <input type="radio" name="proveedor" value={o.id} checked={proveedor === o.id} disabled={!activo} onChange={() => setProveedor(o.id)} />
          <span><strong>{o.nombre}</strong> · {activo ? o.ayuda : t.soonShort}</span>
        </label>; })}
      </fieldset>
      <p className="pay-hint">{t.payFees}</p>
      <label className="honeypot" aria-hidden="true">{t.website}<input name="website" tabIndex={-1} autoComplete="off" /></label>
      <button className="dialog-action" disabled={ocupado || !proveedor || !monto}>{ocupado ? t.payBusy : t.payContinue}</button>
      <p role="alert">{aviso}</p>
    </form>
  </dialog>;
}
