"use client";
/* eslint-disable @next/next/no-img-element -- imágenes nativas con srcset: next.config usa images.unoptimized y la CSP no admite estilos inline */
import { useCallback, useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { iconosCategoria, llenar, ordenCategorias, type CategoriaId } from "@/lib/diccionario-invitacion-final";
import type { Regalo } from "@/lib/esquema-evento";
import { AvisoCopia, HojaAporte, useCopiar } from "./hoja-aporte";
import type { DatosInvitacionFinal, EstadoServidor, Reserva } from "./tipos";

type Props = {
  datos: DatosInvitacionFinal;
  activo: boolean;
  etiquetaRetorno: string;
  onVolver: () => void;
  cargarImagenes: boolean;
  refVolver: RefObject<HTMLButtonElement | null>;
};
type Hoja = { regalo: Regalo; reserva?: Reserva };

async function llamar(url: string, cuerpo?: unknown) {
  const r = await fetch(url, cuerpo === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  const datos = await r.json();
  return { ok: r.ok, status: r.status, datos };
}

export function PanelRegalos({ datos, activo, etiquetaRetorno, onVolver, cargarImagenes, refVolver }: Props) {
  const { dic, slug, lang } = datos;
  const base = `/api/eventos/${slug}`, clave = `reservas:${slug}`;
  const [filtro, setFiltro] = useState<CategoriaId>("todos");
  const [estados, setEstados] = useState<Record<string, EstadoServidor>>({});
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [hoja, setHoja] = useState<Hoja | null>(null);
  const [nombre, setNombre] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const [aporteAbierto, setAporteAbierto] = useState(false);
  // La dirección de entrega solo llega del servidor con una reserva válida; vive solo en memoria (no se guarda en localStorage).
  const [direcciones, setDirecciones] = useState<Record<string, { estado: "valida" | "error"; direccion?: string }>>({});
  const [intentoDireccion, setIntentoDireccion] = useState(0);
  const copiaDireccion = useCopiar();
  const refHoja = useRef<HTMLElement>(null);
  const refNombre = useRef<HTMLInputElement>(null);
  const refDisparador = useRef<HTMLElement | null>(null);
  const refPanel = useRef<HTMLElement>(null);
  const hojaAbierta = hoja !== null || aporteAbierto;

  const refrescar = useCallback(async () => {
    try {
      const { ok, datos: d } = await llamar(`${base}/regalos`);
      if (!ok || !Array.isArray(d.regalos)) throw new Error("estado");
      setEstados(Object.fromEntries((d.regalos as { id: string; estado: EstadoServidor }[]).map((g) => [g.id, g.estado])));
      setAviso((a) => (a === dic.regErrorCarga ? "" : a));
    } catch { setAviso(dic.regErrorCarga); }
  }, [base, dic.regErrorCarga]);

  useEffect(() => {
    // Las reservas que este navegador hizo (para poder cancelarlas) y el estado del servidor, que es el que manda.
    const t = setTimeout(() => {
      try {
        const guardadas = JSON.parse(localStorage.getItem(clave) || "[]");
        if (Array.isArray(guardadas)) setReservas(guardadas.filter((r) => typeof r?.id === "string" && typeof r.token === "string" && typeof r.giftId === "string" && Date.parse(r.vence) > Date.now()));
      } catch { /* sin almacenamiento: solo se pierde la opción de cancelar desde este navegador */ }
    }, 0);
    const primera = setTimeout(() => void refrescar(), 0);
    const intervalo = setInterval(refrescar, 30000);
    return () => { clearTimeout(t); clearTimeout(primera); clearInterval(intervalo); };
  }, [clave, refrescar]);
  // Al abrir el panel se vuelve a "Todos" (como el original) y se actualiza el estado del servidor.
  const [estabaActivo, setEstabaActivo] = useState(activo);
  if (estabaActivo !== activo) { setEstabaActivo(activo); if (activo) setFiltro("todos"); }
  useEffect(() => { if (!activo) return; const t = setTimeout(() => void refrescar(), 0); return () => clearTimeout(t); }, [activo, refrescar]);
  useEffect(() => { if (hoja && !hoja.reserva) refNombre.current?.focus({ preventScroll: true }); else if (hoja || aporteAbierto) refHoja.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }); }, [hoja, aporteAbierto]);
  // Reserva reabierta (p. ej. tras recargar): la dirección no se guardó, se vuelve a pedir al servidor con el token de la reserva.
  const reservaAbierta = hoja?.reserva;
  const pedirDireccion = datos.entrega?.modo === "direccion" && !!reservaAbierta && !direcciones[reservaAbierta.id];
  useEffect(() => {
    if (!pedirDireccion || !reservaAbierta) return;
    const { id, token } = reservaAbierta; let vigente = true;
    void llamar(`${base}/reservas/${id}/consulta`, { token }).then(({ ok, datos: d }) => {
      if (!ok) throw new Error("consulta");
      if (vigente) setDirecciones((m) => ({ ...m, [id]: { estado: "valida", direccion: typeof d.entrega?.direccion === "string" ? d.entrega.direccion : undefined } }));
    }).catch(() => { if (vigente) setDirecciones((m) => ({ ...m, [id]: { estado: "error" } })); });
    return () => { vigente = false; };
  }, [pedirDireccion, reservaAbierta, base, intentoDireccion]);

  const cerrarHoja = useCallback(() => { setHoja(null); setAporteAbierto(false); setAviso(""); requestAnimationFrame(() => refDisparador.current?.focus({ preventScroll: true })); }, []);
  // Hoja modal: el panel de fondo queda inerte, Tab/Shift+Tab no salen de la hoja y Esc la cierra (con el foco donde esté).
  useEffect(() => {
    if (!hojaAbierta) return;
    const panel = refPanel.current;
    panel?.setAttribute("inert", "");
    const tecla = (e: KeyboardEvent) => {
      const h = refHoja.current;
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); cerrarHoja(); return; }
      if (e.key !== "Tab" || !h) return;
      const foco = Array.from(h.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), a[href]"));
      if (!foco.length) { e.preventDefault(); h.focus(); return; }
      const primero = foco[0], ultimo = foco[foco.length - 1], actual = document.activeElement;
      if (!h.contains(actual)) { e.preventDefault(); (e.shiftKey ? ultimo : primero).focus(); }
      else if (e.shiftKey && actual === primero) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && actual === ultimo) { e.preventDefault(); primero.focus(); }
    };
    window.addEventListener("keydown", tecla, true);
    return () => { window.removeEventListener("keydown", tecla, true); panel?.removeAttribute("inert"); };
  }, [hojaAbierta, cerrarHoja]);

  function guardar(rs: Reserva[]) { setReservas(rs); try { localStorage.setItem(clave, JSON.stringify(rs)); } catch { /* ignorar */ } }
  function abrirHoja(e: React.MouseEvent<HTMLButtonElement>, regalo: Regalo, reserva?: Reserva) {
    refDisparador.current = e.currentTarget; setAviso(""); setHoja({ regalo, reserva });
  }

  async function reservar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!hoja || ocupado) return;
    setOcupado(true); setAviso("");
    try {
      const { ok, status, datos: d } = await llamar(`${base}/regalos/${hoja.regalo.id}/reservar`, { nombre: nombre.trim() });
      if (ok) {
        const nueva: Reserva = { id: d.id, token: d.token, giftId: hoja.regalo.id, monto: Number(d.monto) || 0, correo: String(d.correo ?? ""), amazon: String(d.amazon ?? ""), vence: String(d.vence) };
        guardar([...reservas.filter((r) => r.giftId !== nueva.giftId), nueva]);
        if (typeof d.entrega?.direccion === "string") setDirecciones((m) => ({ ...m, [nueva.id]: { estado: "valida", direccion: d.entrega.direccion } }));
        setHoja({ regalo: hoja.regalo, reserva: nueva });
      } else { setAviso(status === 409 ? dic.resNoDisponible : dic.resError); }
      await refrescar();
    } catch { setAviso(dic.resError); }
    finally { setOcupado(false); }
  }
  async function cambiar(accion: "enviado" | "cancelar") {
    const r = hoja?.reserva;
    if (!r || ocupado) return;
    setOcupado(true); setAviso("");
    try {
      const { ok } = await llamar(`${base}/reservas/${r.id}/${accion}`, accion === "enviado" ? { token: r.token, lang } : { token: r.token });
      if (!ok) throw new Error("cambio");
      guardar(reservas.filter((x) => x.id !== r.id));
      await refrescar();
      cerrarHoja();
    } catch { setAviso(dic.resError); }
    finally { setOcupado(false); }
  }

  return <div className="gift-screen" id="giftScreen" aria-hidden={!activo}>
    <section ref={refPanel} className="gift-panel" role="dialog" aria-modal="true" aria-labelledby="giftTitle">
      <button ref={refVolver} className="gift-back" id="giftBack" type="button" aria-label={etiquetaRetorno} onClick={onVolver}>‹</button>
      {cargarImagenes && <img className="gift-ornament" id="giftOrnament" src="/assets/invitacion-final/adorno-720.webp" srcSet="/assets/invitacion-final/adorno-720.webp 720w, /assets/invitacion-final/adorno-1440.webp 1440w" sizes="(max-width: 700px) 70vw, 710px" alt="" aria-hidden="true" draggable={false} />}
      <p className="rsvp-eyebrow gift-kicker">{datos.padres}</p>
      <h2 id="giftTitle">{dic.regTitulo}</h2>
      <p className="gift-intro">{dic.regIntro}</p>
      <div className="gift-category-grid" id="giftCategoryGrid" role="group" aria-label={dic.regFiltrar}>
        {ordenCategorias.map((c) => <button key={c} className="gift-category" type="button" aria-pressed={filtro === c} onClick={() => setFiltro(c)}>
          <span className="gift-category-icon" aria-hidden="true">{iconosCategoria[c]}</span><span className="gift-category-label">{dic.categorias[c]}</span>
        </button>)}
      </div>
      <div className="gift-product-grid" id="giftProductGrid" aria-live="polite">
        {datos.regalos.filter((g) => g.tipo === "producto").map((g) => {
          const estado = estados[g.id] ?? "disponible";
          const mia = reservas.find((r) => r.giftId === g.id);
          const elegido = estado !== "disponible";
          const nombreRegalo = g.nombre[lang];
          return <article key={g.id} className="gift-product" data-category={g.categoria} hidden={filtro !== "todos" && g.categoria !== filtro}>
            {cargarImagenes && g.imagen && <img className="gift-product-image" src={g.imagen} width={272} height={144} alt={g.imagenAlt?.[lang] ?? nombreRegalo} />}
            <span className="gift-state" hidden={!elegido}>{dic.elegido}</span>
            <h3>{nombreRegalo}</h3><p className="gift-product-description">{g.detalle ? `(${g.detalle[lang]})` : ""}</p>
            <button className="gift-reserve" type="button" aria-pressed={elegido} disabled={elegido && !mia} aria-label={mia && estado === "reservado" ? llenar(dic.regCancelarMia, { regalo: nombreRegalo }) : undefined}
              onClick={(e) => abrirHoja(e, g, elegido ? mia : undefined)}>
              <span className="gift-present-icon" aria-hidden="true"></span><span className="gift-reserve-label">{elegido ? dic.elegido : dic.reservar}</span>
            </button>
          </article>;
        })}
        {datos.aportes && <article className="gift-product gift-product-aporte" data-category="aporte">
          {cargarImagenes && <img className="gift-product-image gift-product-image-aporte" src="/assets/invitacion-final/aporte-sobre-272.webp" srcSet="/assets/invitacion-final/aporte-sobre-272.webp 272w, /assets/invitacion-final/aporte-sobre-544.webp 544w" sizes="272px" width={272} height={144} alt={dic.aporteAlt} />}
          <h3>{dic.aporteTitulo}</h3><p className="gift-product-description">{dic.aporteDetalle}</p>
          <button className="gift-reserve" type="button" onClick={(e) => { refDisparador.current = e.currentTarget; setAviso(""); setAporteAbierto(true); }}>
            <span className="gift-present-icon" aria-hidden="true"></span><span className="gift-reserve-label">{dic.aporteBoton}</span>
          </button>
        </article>}
      </div>
      <p className="gift-empty" role="alert" hidden={!aviso || hoja !== null}>{aviso}</p>
      <div className="gift-reservation-note"><span className="gift-present-icon" aria-hidden="true"></span><span>{dic.regNota}</span></div>
      <button className="gift-return" id="giftReturn" type="button" onClick={onVolver}>{etiquetaRetorno}</button>
    </section>

    {hojaAbierta && <div className="gift-sheet-screen">
      <section ref={refHoja} className="gift-sheet" role="dialog" aria-modal="true" aria-labelledby="giftSheetTitle" tabIndex={-1}>
        {aporteAbierto ? <HojaAporte datos={datos} onCerrar={cerrarHoja} /> : !hoja?.reserva ? <form onSubmit={reservar}>
          <h2 id="giftSheetTitle">{dic.resTitulo}</h2>
          <p>{llenar(dic.resTexto, { regalo: hoja?.regalo.nombre[lang] ?? "" })}</p>
          <label className="gift-sheet-field"><span className="field-label">{dic.nombre}</span>
            <input ref={refNombre} type="text" name="nombre" required minLength={2} maxLength={70} autoComplete="name" placeholder={dic.nombre} value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
          <p className="rsvp-error" role="alert">{aviso}</p>
          <div className="gift-actions">
            <button className="gift-explore" type="submit" disabled={ocupado}>{dic.resConfirmar}</button>
            <button className="gift-return-sheet" type="button" onClick={cerrarHoja}>{dic.resCancelar}</button>
          </div>
        </form> : <div>
          <h2 id="giftSheetTitle">{dic.resHecho}</h2>
          <p>{llenar(dic.resHechoTexto, { regalo: hoja.regalo.nombre[lang] })}</p>
          {datos.entrega && (datos.entrega.modo === "direccion" && !direcciones[hoja.reserva.id] ? <p role="status">{dic.entregaCargando}</p>
          : datos.entrega.modo === "direccion" && direcciones[hoja.reserva.id]?.estado === "error" ? <>
            <p className="rsvp-error" role="alert">{dic.entregaError}</p>
            <button className="gift-return-sheet" type="button" onClick={() => {
              const id = hoja.reserva!.id;
              setDirecciones((m) => { const siguiente = { ...m }; delete siguiente[id]; return siguiente; });
              setIntentoDireccion((i) => i + 1);
            }}>{dic.entregaReintentar}</button>
          </> : direcciones[hoja.reserva.id]?.direccion ? <>
            <p>{dic.entregaDireccion}</p>
            <p className="gift-address">{direcciones[hoja.reserva.id].direccion}</p>
            <button className="gift-return-sheet" type="button" onClick={() => void copiaDireccion.copiar(direcciones[hoja.reserva!.id].direccion!)}>{dic.entregaCopiar}</button>
            <AvisoCopia estado={copiaDireccion.estado} dic={dic} />
          </> : <p>{datos.entrega.notas ?? dic.entregaEvento}</p>)}
          {hoja.regalo.tiendas && hoja.regalo.tiendas.length > 0 && <div className="gift-stores">
            <p>{dic.tiendasTitulo}</p>
            <div className="gift-sheet-stack">
              {hoja.regalo.tiendas.map((t) => <a key={t.farmacia} className="gift-explore" href={t.url} target="_blank" rel="noopener noreferrer">
                {llenar(dic.tiendaComprar, { tienda: dic.tiendas[t.farmacia] ?? t.farmacia })}<span className="gift-visually-hidden"> {dic.tiendaNueva}</span></a>)}
            </div>
          </div>}
          {hoja.reserva.monto > 0 && <p>{llenar(dic.resMonto, { monto: hoja.reserva.monto.toFixed(2), correo: hoja.reserva.correo })}</p>}
          <p className="rsvp-error" role="alert">{aviso}</p>
          <div className="gift-sheet-stack">
            <button className="gift-explore" type="button" disabled={ocupado} onClick={() => cambiar("enviado")}>{dic.resEntregado}</button>
            <button className="gift-return-sheet" type="button" disabled={ocupado} onClick={() => cambiar("cancelar")}>{dic.resCancelarReserva}</button>
            <button className="gift-return-sheet" type="button" onClick={cerrarHoja}>{dic.resCerrar}</button>
          </div>
        </div>}
      </section>
    </div>}
  </div>;
}
