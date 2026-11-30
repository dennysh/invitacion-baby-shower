"use client";
/* eslint-disable @next/next/no-img-element -- imágenes nativas con srcset: next.config usa images.unoptimized y la CSP no admite estilos inline */
/*
  Plantilla `invitacion-final`: trasplante del HTML/CSS/JS de Dennys (referencias/invitacion-final).
  - El CSS vive en invitacion-final.base.css (copia regla por regla) e invitacion-final.ajustes.css (únicos cambios: D1-D3, fuentes, CSP).
  - La escena conserva los mismos tiempos del original; las clases de fase se aplican con classList, igual que él.
  - Nada de style="" ni <style>: la CSP solo admite hojas de estilo propias.
*/
import { useCallback, useEffect, useRef, useState } from "react";
import { llenar } from "@/lib/diccionario-invitacion-final";
import { clasesFuentes } from "./fuentes";
import { PanelAsistencia } from "./panel-asistencia";
import { PanelGaleria } from "./panel-galeria";
import { PanelRegalos } from "./panel-regalos";
import type { DatosInvitacionFinal, Panel, Respuesta, RetornoRegalos } from "./tipos";
import "./invitacion-final.base.css";
import "./invitacion-final.ajustes.css";

const RUTA = "/assets/invitacion-final";
const FASES = ["is-opening", "phase-release", "phase-flap", "phase-card", "is-open"];

export function InvitacionFinal({ datos }: { datos: DatosInvitacionFinal }) {
  const { dic } = datos;
  const abiertaDesdeInicio = datos.inicial === "regalos";
  const [panel, setPanel] = useState<Panel>(abiertaDesdeInicio ? "gift" : null);
  const [retorno, setRetorno] = useState<RetornoRegalos>("invitation");
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [anuncio, setAnuncio] = useState(dic.anuncioInicial);
  const [cargar, setCargar] = useState(false);
  const escena = useRef<HTMLElement>(null);
  const tapZone = useRef<HTMLButtonElement>(null);
  const botonAbrir = useRef<HTMLButtonElement>(null);
  const rsvpAbrir = useRef<HTMLButtonElement>(null);
  const regalosDesdeInvitacion = useRef<HTMLButtonElement>(null);
  const refNombre = useRef<HTMLInputElement>(null);
  const refRsvpCerrar = useRef<HTMLButtonElement>(null);
  const refIdeas = useRef<HTMLButtonElement>(null);
  const galeriaDesdeInvitacion = useRef<HTMLButtonElement>(null);
  const refGalCerrar = useRef<HTMLButtonElement>(null);
  const refSugerencias = useRef<HTMLButtonElement>(null);
  const refVolver = useRef<HTMLButtonElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ocupado = useRef(false);
  const foco = useRef<HTMLElement | null>(null);
  const panelRef = useRef<Panel>(panel);
  useEffect(() => { panelRef.current = panel; }, [panel]);

  useEffect(() => {
    // Dos frames dejan pintar la entrada antes de pedir el resto de imágenes (tarjeta, sobre abierto, regalos, fondos).
    let segundo = 0;
    const primero = requestAnimationFrame(() => { segundo = requestAnimationFrame(() => setCargar(true)); });
    return () => { cancelAnimationFrame(primero); cancelAnimationFrame(segundo); };
  }, []);
  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  const limpiarTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const fase = (clase: string, texto: string, ms: number) => timers.current.push(setTimeout(() => { escena.current?.classList.add(clase); setAnuncio(texto); }, ms));

  const reiniciar = useCallback(() => {
    const el = escena.current; if (!el) return;
    limpiarTimers();
    ocupado.current = false;
    el.classList.add("resetting");
    el.classList.remove(...FASES);
    if (tapZone.current) tapZone.current.disabled = false;
    setAnuncio(dic.anuncioInicial);
    void el.offsetWidth;
    el.classList.remove("resetting");
  }, [dic.anuncioInicial]);

  const abrir = useCallback(() => {
    const el = escena.current; if (!el || ocupado.current) return;
    ocupado.current = true;
    setCargar(true);
    if (tapZone.current) tapZone.current.disabled = true;
    el.classList.remove("is-open", "phase-release", "phase-flap", "phase-card");
    void el.offsetWidth; // arranque limpio: la repetición corre la secuencia completa
    el.classList.add("is-opening");
    setAnuncio(dic.anuncio1);
    // Tiempos del original (320/820/1380/4500 ms). Con prefers-reduced-motion se acorta la espera, no el contenido.
    const reducida = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const t = reducida ? [40, 80, 120, 700] : [320, 820, 1380, 4500];
    fase("phase-release", dic.anuncio2, t[0]);
    fase("phase-flap", dic.anuncio3, t[1]);
    fase("phase-card", llenar(dic.anuncio4, { padres: datos.padres }), t[2]);
    timers.current.push(setTimeout(() => {
      el.classList.add("is-open");
      el.classList.remove("is-opening");
      ocupado.current = false;
      if (tapZone.current) tapZone.current.disabled = true;
      rsvpAbrir.current?.focus({ preventScroll: true });
    }, t[3]));
  }, [dic, datos.padres]);

  function repetir() { reiniciar(); requestAnimationFrame(abrir); }

  // Paneles (mismas transiciones y retornos que el original).
  const aFoco = (el: HTMLElement | null | undefined) => requestAnimationFrame(() => el?.focus({ preventScroll: true }));
  function abrirRsvp() { foco.current = rsvpAbrir.current; setPanel("rsvp"); aFoco(refNombre.current ?? refRsvpCerrar.current); }
  function cerrarRsvp() { setPanel(null); aFoco(rsvpAbrir.current); }
  function abrirGaleria() { setPanel("gallery"); aFoco(refGalCerrar.current); }
  function cerrarGaleria() { setPanel(null); aFoco(galeriaDesdeInvitacion.current ?? rsvpAbrir.current); }
  function abrirRegalos(destino: RetornoRegalos) { setRetorno(destino); setPanel("gift"); aFoco(refVolver.current); }
  function volverDeRegalos() {
    if (retorno === "rsvp") { setPanel("rsvp"); aFoco(refIdeas.current ?? refRsvpCerrar.current); }
    else if (retorno === "gallery") { setPanel("gallery"); aFoco(refSugerencias.current); }
    else { setPanel(null); aFoco(regalosDesdeInvitacion.current ?? rsvpAbrir.current); }
  }
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (e.key !== "Escape" || document.querySelector(".gift-sheet")) return;
      const actual = panelRef.current;
      if (actual === "gift") volverDeRegalos();
      else if (actual === "gallery") cerrarGaleria();
      else if (actual === "rsvp") cerrarRsvp();
      else if (escena.current?.classList.contains("is-open") && !abiertaDesdeInicio) reiniciar();
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  const t = datos.titulo;
  const claseVentana = `stage-window${panel === "rsvp" ? " rsvp-active" : ""}${panel === "gallery" ? " gallery-active" : ""}${panel === "gift" ? " gift-active" : ""}`;
  const etiquetaRetorno = retorno === "rsvp" ? dic.regVolverConfirmacion : retorno === "invitation" ? dic.volverInvitacion : dic.regVolverGaleria;
  const mapa = datos.mapa;

  return <div className={`if-root ${clasesFuentes}${cargar ? " if-ready" : ""}`} lang={datos.lang}>
    <main className="theatre" aria-label={dic.teatro}>
      <div className="ambient" aria-hidden="true"></div>
      <div className={claseVentana} id="stageWindow">
        <section ref={escena} className={abiertaDesdeInicio ? "scene is-open" : "scene"} id="scene" aria-label={dic.escena} inert={panel !== null}>
          <h1 className="sr-only">{t.principal} {t.secundario} · {datos.padres}</h1>
          <img className="master" src={`${RUTA}/escena-810.webp`} srcSet={`${RUTA}/escena-540.webp 540w, ${RUTA}/escena-810.webp 810w, ${RUTA}/escena-1086.webp 1086w`} sizes="75vh" width={1086} height={1448} alt={dic.escenaAlt} draggable={false} fetchPriority="high" loading="eager" decoding="async" />
          <div className="light-vignette" aria-hidden="true"></div>

          <div className="masthead" aria-hidden="true">
            <p className="eyebrow">{dic.eyebrow}</p>
            <p className="masthead-title">{datos.padres}</p>
            <div className="heart-rule"><span className="heart">♥</span></div>
          </div>

          <div className="envelope-glow" aria-hidden="true"></div>
          <img className="sealed-envelope" id="sealedEnvelope" src={`${RUTA}/sobre-sellado-525.webp`} srcSet={`${RUTA}/sobre-sellado-525.webp 525w, ${RUTA}/sobre-sellado-1050.webp 1050w`} sizes="28vh" width={1050} height={1024} alt="" aria-hidden="true" draggable={false} />
          {cargar && <img className="opening-envelope" id="openingEnvelope" src={`${RUTA}/sobre-abierto-338.webp`} srcSet={`${RUTA}/sobre-abierto-338.webp 338w, ${RUTA}/sobre-abierto-675.webp 675w`} sizes="28vh" width={675} height={680} alt="" aria-hidden="true" draggable={false} />}
          <div className="flap-motion" aria-hidden="true"></div>
          <div className="seal-flare" aria-hidden="true"></div>

          <article className="invitation-card" id="invitationCard" aria-label={dic.tarjeta}>
            <div className="card-copy">
              {cargar && <>
                <div className="card-top-ornament" aria-hidden="true"><img src={`${RUTA}/adorno-1440.webp`} srcSet={`${RUTA}/adorno-720.webp 720w, ${RUTA}/adorno-1440.webp 1440w`} sizes="60vh" alt="" draggable={false} /></div>
                <img className="card-branch card-branch-left" src={`${RUTA}/rama-izq-363.webp`} srcSet={`${RUTA}/rama-izq-363.webp 363w, ${RUTA}/rama-izq-725.webp 725w`} sizes="12vh" alt="" aria-hidden="true" draggable={false} />
                <img className="card-branch card-branch-right" src={`${RUTA}/rama-der-363.webp`} srcSet={`${RUTA}/rama-der-363.webp 363w, ${RUTA}/rama-der-725.webp 725w`} sizes="12vh" alt="" aria-hidden="true" draggable={false} />
                <div className="card-top-spacer" aria-hidden="true"></div>
                <p className="kicker">{datos.padres.toUpperCase()}</p>
                <div className="card-divider" aria-hidden="true">♥</div>
                <p className="invitation-note">{dic.milagro}</p>
                <h2 className="event-name"><span className="event-name-main">{t.principal}</span>{t.secundario && <span className="event-name-sub">{t.secundario}</span>}</h2>
                <p className="event-intro">{dic.intro}</p>
                <p className="event-date"><strong>{datos.dia}</strong><span>{datos.mesAnio}</span></p>
                <p className="event-time">{datos.hora}</p>
                {datos.lugar && <p className="event-location"><span className="pin-icon" aria-hidden="true"></span>{datos.lugar}</p>}
                {datos.cierre && <p className="welcome">{datos.cierre}</p>}
                <div className="card-actions">
                  <button ref={rsvpAbrir} className="rsvp-open" id="rsvpOpen" type="button" onClick={abrirRsvp}><span className="calendar-icon" aria-hidden="true">✓</span> {dic.confirmar}</button>
                  <div className="invite-links">
                    {mapa && <a href={mapa} target="_blank" rel="noopener noreferrer"><span className="pin-icon" aria-hidden="true"></span> {dic.ubicacion}</a>}
                    <button ref={regalosDesdeInvitacion} id="giftFromInvite" type="button" onClick={() => abrirRegalos("invitation")}><span className="gift-link-icon" aria-hidden="true"></span> {dic.regalos}</button>
                    <button ref={galeriaDesdeInvitacion} id="galleryFromInvite" type="button" onClick={abrirGaleria}><span className="photo-link-icon" aria-hidden="true"></span> {dic.galTitulo}</button>
                  </div>
                </div>
                <img className="card-divider-art" src={`${RUTA}/divisor-724.webp`} srcSet={`${RUTA}/divisor-724.webp 724w, ${RUTA}/divisor-1086.webp 1086w`} sizes="40vh" alt="" aria-hidden="true" draggable={false} />
              </>}
            </div>
          </article>

          <button ref={tapZone} className="tap-zone" id="tapZone" type="button" aria-label={dic.tocaAria} onClick={abrir} disabled={abiertaDesdeInicio}></button>
          <button ref={botonAbrir} className="touch-prompt" id="openButton" type="button" onClick={abrir}>
            <span className="touch-icon" aria-hidden="true">☝</span>
            <span>{dic.tocaLinea1}<br />{dic.tocaLinea2}</span>
          </button>
          <div className="final-actions" id="finalActions">
            <button className="replay replay-only" id="replayButton" type="button" onClick={repetir}><span aria-hidden="true">↻</span> {dic.repetir}</button>
          </div>
          <p className="stage-note" id="stageNote">{dic.nota}</p>
          <p className="sr-only" id="announcement" aria-live="polite">{anuncio}</p>
        </section>

        <PanelAsistencia datos={datos} activo={panel === "rsvp"} cargarImagenes={cargar} respuesta={respuesta} onRespuesta={setRespuesta} onCerrar={cerrarRsvp} onVerIdeas={() => abrirRegalos("rsvp")} refNombre={refNombre} refCerrar={refRsvpCerrar} refIdeas={refIdeas} />
        <PanelGaleria datos={datos} activo={panel === "gallery"} onCerrar={cerrarGaleria} onSugerencias={() => abrirRegalos("gallery")} refCerrar={refGalCerrar} refSugerencias={refSugerencias} />
        <PanelRegalos datos={datos} activo={panel === "gift"} etiquetaRetorno={etiquetaRetorno} onVolver={volverDeRegalos} cargarImagenes={cargar} refVolver={refVolver} />
      </div>
    </main>
  </div>;
}
