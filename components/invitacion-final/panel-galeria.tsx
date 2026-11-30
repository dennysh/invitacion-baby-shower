"use client";
/* eslint-disable @next/next/no-img-element -- fotos webp con srcset y carga diferida; next.config usa images.unoptimized */
// Panel "Nuestra dulce espera" del original. Se trasplanta tal cual, con la misma navegación que tiene el original.
import type { RefObject } from "react";
import type { DatosInvitacionFinal } from "./tipos";

type Props = {
  datos: DatosInvitacionFinal;
  activo: boolean;
  onCerrar: () => void;
  onSugerencias: () => void;
  refCerrar: RefObject<HTMLButtonElement | null>;
  refSugerencias: RefObject<HTMLButtonElement | null>;
};

export function PanelGaleria({ datos, activo, onCerrar, onSugerencias, refCerrar, refSugerencias }: Props) {
  const { dic } = datos;
  const ruta = (base: string) => ({
    src: `${base}-960.webp`,
    srcSet: `${base}-480.webp 480w, ${base}-960.webp 960w, ${base}-1440.webp 1440w`,
  });
  return <div className="gallery-screen" id="galleryScreen" aria-hidden={!activo}>
    <section className="gallery-panel" role="dialog" aria-modal="true" aria-labelledby="galleryTitle">
      <header className="gallery-head">
        <button ref={refCerrar} className="gallery-close" id="galleryClose" type="button" aria-label={dic.galCerrar} onClick={onCerrar}>×</button>
        <p className="rsvp-eyebrow">{datos.padres}</p>
        <h2 id="galleryTitle">{dic.galTitulo}</h2>
        <p>{dic.galTexto}</p>
      </header>
      <div className="gallery-track" role="group" aria-label={dic.galAria}>
        {datos.galeria.map((f, i) => <figure key={`${i}-${f.pie}`} className="memory-card">
          {f.imagen
            ? <div className="memory-photo"><img {...ruta(f.imagen)} sizes="(max-width: 560px) 45vw, 260px" alt={f.pie} loading="lazy" decoding="async" draggable={false} /></div>
            : <div className="memory-placeholder"><span>{f.marcador}</span></div>}
          <figcaption>{f.pie}</figcaption>
        </figure>)}
      </div>
      <section className="gift-invite" aria-labelledby="giftInviteTitle">
        <div className="gift-mark" aria-hidden="true">✿</div>
        <div>
          <h3 id="giftInviteTitle">{dic.galIdeas}</h3>
          <p>{dic.galIdeasTexto}</p>
        </div>
        <button ref={refSugerencias} className="gift-open" id="giftOpen" type="button" onClick={onSugerencias}>{dic.galSugerencias}</button>
      </section>
    </section>
  </div>;
}
