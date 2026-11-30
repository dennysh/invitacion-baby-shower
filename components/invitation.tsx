"use client";
import { useRef, useState } from "react";
import { FormularioRsvp } from "@/components/participacion";
import { PortadaOsitoReal } from "@/components/portada-osito-real";
import { PortadaOso } from "@/components/portada-oso";
import Link from "next/link";
import { FechaNacimientoEstimada } from "@/components/fecha-nacimiento-estimada";
import Image from "next/image";
import type { Lang, Textos } from "@/lib/diccionarios";
import type { Evento } from "@/lib/esquema-evento";
import { Countdown } from "@/components/countdown";

type Props = {
  children?: React.ReactNode;
  saludo?: string; bebe?: string; frase: string; subfrase?: string; cierre?: string;
  slug: string;
  lang: Lang;
  t: Textos;
  titulo: string;
  padres: string;
  plantilla: Evento["plantilla"];
  fecha: string;
  fechaNacimientoEstimada?: string;
  lugar?: string;
};

export function Invitation({ slug, lang, t, titulo, padres, plantilla, fecha, fechaNacimientoEstimada, lugar, children, ...copy }: Props) {
  const [abierta, setAbierta] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const coverRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const carta = plantilla === "carta";
  const base = carta ? "/assets/carta" : "/assets/cajita";
  function toggle(open: boolean) {
    setAbierta(open);
    requestAnimationFrame(() => (open ? titleRef.current : coverRef.current)?.focus({ preventScroll: true }));
  }
  const detalles = <>
      {abierta && <Countdown fecha={fecha} lugar={lugar} lang={lang} t={t} />}
      {abierta && fechaNacimientoEstimada && <FechaNacimientoEstimada fecha={fechaNacimientoEstimada} lang={lang} t={t}/>}
      {abierta && <><button className="dialog-action" onClick={() => dialogRef.current?.showModal()}>{t.rsvp}</button><Link id="ver-regalos" className="dialog-action gift-page-link" href={`/${lang}/${slug}/regalos`}>{t.seeGiftList}</Link></>}
  </>;
  return <>
    <section className={`invitation ${plantilla} ${abierta ? "open" : ""}`}>
      {abierta && plantilla !== "osito-real" && <button className="reset" type="button" onClick={() => toggle(false)}>{plantilla === "oso" ? t.bearReplay : t.close}</button>}
      {plantilla === "osito-real" ? <PortadaOsitoReal abierta={abierta} toggle={toggle} t={t} padres={padres} coverRef={coverRef}/> : plantilla === "oso" ? <PortadaOso {...copy} abierta={abierta} toggle={toggle} lang={lang} t={t} padres={padres} fecha={fecha} lugar={lugar} titleRef={titleRef} coverRef={coverRef}/> : <div className="stage">
        <button ref={coverRef} type="button" className="cover" aria-label={carta ? t.openCard : t.openBox} onClick={() => toggle(true)} inert={abierta}>
          <Image src={`${base}-cerrada.webp`} alt="" fill priority sizes="(max-width: 600px) 92vw, 390px" />
          <span className="tag">{t.toYou}</span><span className="hint">{carta ? t.touchSeal : t.touchBow}</span>
        </button>
        <div className="inside" inert={!abierta} aria-hidden={!abierta}>
          {abierta && <Image src={`${base}-abierta.webp`} alt="" fill priority={false} sizes="(max-width: 600px) 92vw, 390px" />}
          <h1 ref={titleRef} tabIndex={-1} className="title">{titulo}</h1>
          <p className="names">{padres}</p>
          {carta && <p className="occasion">{t.occasion}</p>}
          <button className="action" type="button" onClick={() => carta ? dialogRef.current?.showModal() : document.getElementById("ver-regalos")?.scrollIntoView({behavior:"smooth"})}>{carta ? t.rsvp : t.seeInvitation}</button>
        </div>
      </div>}
      {plantilla === "osito-real" ? <div id="real-details" className="real-details" hidden={!abierta} inert={!abierta} aria-hidden={!abierta}>
        {abierta && <><h1 className="sr-only">{titulo}</h1><h2 ref={titleRef} tabIndex={-1}>{titulo}</h2></>}
        {detalles}
      </div> : detalles}
    </section>
    <dialog ref={dialogRef} aria-labelledby="dialog-heading">
      <form method="dialog"><button className="dismiss" aria-label={t.closeDialog}>×</button></form>
      <h2 id="dialog-heading">{t.rsvp}</h2><FormularioRsvp slug={slug} t={t}/>
    </dialog>
    <div hidden={(plantilla === "oso" || plantilla === "osito-real") && !abierta} inert={(plantilla === "oso" || plantilla === "osito-real") && !abierta} aria-hidden={(plantilla === "oso" || plantilla === "osito-real") && !abierta}>{children}</div>
  </>;
}
