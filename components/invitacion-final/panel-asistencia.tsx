"use client";
/* eslint-disable @next/next/no-img-element -- imágenes nativas con srcset: next.config usa images.unoptimized y la CSP no admite estilos inline */
import { useState, type FormEvent, type RefObject } from "react";
import { llenar } from "@/lib/diccionario-invitacion-final";
import type { DatosInvitacionFinal, Respuesta } from "./tipos";

type Props = {
  datos: DatosInvitacionFinal;
  activo: boolean;
  cargarImagenes: boolean;
  respuesta: Respuesta | null;
  onRespuesta: (r: Respuesta) => void;
  onCerrar: () => void;
  onVerIdeas: () => void;
  refNombre: RefObject<HTMLInputElement | null>;
  refCerrar: RefObject<HTMLButtonElement | null>;
  refIdeas: RefObject<HTMLButtonElement | null>;
};

export function PanelAsistencia({ datos, activo, cargarImagenes, respuesta, onRespuesta, onCerrar, onVerIdeas, refNombre, refCerrar, refIdeas }: Props) {
  const { dic, slug } = datos;
  const [nombre, setNombre] = useState("");
  const [asistencia, setAsistencia] = useState<"" | "yes" | "no">("");
  const [acompanante, setAcompanante] = useState(false);
  const [editando, setEditando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const mostrarGracias = respuesta !== null && !editando;

  function cambiarAsistencia(valor: "yes" | "no") {
    setAsistencia(valor);
    if (valor !== "yes") setAcompanante(false);
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando) return;
    const limpio = nombre.trim();
    if (!limpio || !asistencia) return;
    const asiste = asistencia === "yes";
    const conAcompanante = asiste && acompanante;
    const website = String(new FormData(e.currentTarget).get("website") ?? "");
    setEnviando(true); setError("");
    try {
      const r = await fetch(`/api/eventos/${slug}/rsvp`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: limpio, asiste, acompanantes: conAcompanante ? 1 : 0, website }),
      });
      if (r.ok) { onRespuesta({ nombre: limpio, asiste, acompanante: conAcompanante }); setEditando(false); }
      else setError(r.status === 400 ? dic.errorDatos : dic.errorRed);
    } catch { setError(dic.errorRed); }
    finally { setEnviando(false); }
  }

  const invitados = respuesta?.asiste ? (respuesta.acompanante ? 2 : 1) : 0;
  return <div className="rsvp-screen" id="rsvpScreen" aria-hidden={!activo}>
    <section className="rsvp-panel" role="dialog" aria-modal="true" aria-labelledby="rsvpTitle">
      <button ref={refCerrar} className="rsvp-close" type="button" aria-label={dic.asistCerrar} onClick={onCerrar}>×</button>
      <div className="rsvp-top-art" aria-hidden="true">
        {cargarImagenes && <img src="/assets/invitacion-final/adorno-720.webp" srcSet="/assets/invitacion-final/adorno-720.webp 720w, /assets/invitacion-final/adorno-1440.webp 1440w" sizes="(max-width: 600px) 90vw, 560px" alt="" draggable={false} />}
      </div>
      <p className="rsvp-eyebrow">{llenar(dic.asistEyebrow, { padres: datos.padres, fecha: datos.fechaLarga })}</p>
      <h2 id="rsvpTitle">{dic.asistTitulo} <em>{dic.asistTituloEm}</em></h2>
      <p className="rsvp-intro">{dic.asistIntro}</p>

      <form className="rsvp-form" id="rsvpForm" hidden={mostrarGracias} onSubmit={enviar}>
        <label className="name-field">
          <span className="field-label">{dic.nombre}</span>
          <input ref={refNombre} id="guestName" name="guestName" type="text" maxLength={70} minLength={2} autoComplete="name" placeholder={dic.nombre} required value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <span className="person-icon" aria-hidden="true"></span>
        </label>
        <fieldset className="attendance">
          <legend>{dic.podras}</legend>
          <label className="attendance-option"><input type="radio" name="attendance" value="yes" required checked={asistencia === "yes"} onChange={() => cambiarAsistencia("yes")} /><span>{dic.si}</span></label>
          <label className="attendance-option"><input type="radio" name="attendance" value="no" required checked={asistencia === "no"} onChange={() => cambiarAsistencia("no")} /><span>{dic.no}</span></label>
        </fieldset>
        <fieldset className="companion-fieldset" id="companionField" hidden={asistencia === "no"}>
          <legend className="field-label">{dic.conAcompanante}</legend>
          <label className="companion-switch">
            <input id="companionToggle" name="companion" type="checkbox" value="yes" checked={acompanante} onChange={(e) => setAcompanante(e.target.checked)} />
            <span className="switch-track" aria-hidden="true"></span>
            <span>{dic.acompanante}</span>
          </label>
        </fieldset>
        <label className="honeypot" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
        <button className="rsvp-submit" type="submit" disabled={enviando} aria-busy={enviando}><span className="calendar-icon" aria-hidden="true">▦</span> {enviando ? dic.enviando : dic.enviar} <span className="button-arrow" aria-hidden="true">→</span></button>
        <div className="rsvp-footer-ornament" aria-hidden="true">♥</div>
        <p className="rsvp-error" role="alert">{error}</p>
      </form>

      <section className="rsvp-success" id="rsvpSuccess" hidden={!mostrarGracias} aria-live="polite">
        <div className="success-seal" aria-hidden="true">♥</div>
        <h2 id="successTitle">{respuesta ? (respuesta.asiste ? dic.graciasSi : dic.graciasNo) : ""}</h2>
        <p id="successMessage">{respuesta ? (respuesta.asiste ? llenar(dic.mensajeSi, { nombre: respuesta.nombre, n: invitados, personas: invitados === 1 ? dic.persona : dic.personas }) : llenar(dic.mensajeNo, { nombre: respuesta.nombre })) : ""}</p>
        <button ref={refIdeas} className="return-invitation" id="galleryOpen" type="button" onClick={onVerIdeas}>{dic.verIdeas}</button>
        <button className="return-invitation" id="returnInvitation" type="button" onClick={onCerrar}>{dic.volverInvitacion}</button>
        <button className="edit-response" id="editResponse" type="button" onClick={() => { setEditando(true); requestAnimationFrame(() => refNombre.current?.focus({ preventScroll: true })); }}>{dic.cambiar}</button>
      </section>
    </section>
  </div>;
}
