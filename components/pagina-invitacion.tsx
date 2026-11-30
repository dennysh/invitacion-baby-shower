// Componente de servidor: solo calcula las cadenas del idioma activo y las pasa al cliente.
import { Invitation } from "@/components/invitation";
import { diccionarios, type Lang } from "@/lib/diccionarios";
import type { Evento } from "@/lib/esquema-evento";

import type { EntradaMuro } from "@/lib/datos/tipos";
import { EstadoEvento } from "@/components/estado-revelacion";
import { PaginaInvitacionFinal } from "@/components/pagina-invitacion-final";
import { VideoEvento } from "@/components/video-evento";
import type { EstadoRevelacion } from "@/lib/datos/tipos";

export function PaginaInvitacion({ evento, lang, muro = [], estado = {revealed:false} }: { evento: Evento; lang: Lang; muro?: EntradaMuro[]; estado?: EstadoRevelacion }) {
  if (evento.plantilla === "invitacion-final") return <PaginaInvitacionFinal evento={evento} lang={lang} />;
  const t = diccionarios[lang];
  return <main className={`page ${evento.plantilla === "oso" ? "oso-page" : evento.plantilla === "osito-real" ? "real-page" : ""}`} lang={lang} data-reveal={estado.revealed ? estado.gender : undefined}>
    <Invitation
      saludo={evento.saludo?.[lang]}
      bebe={evento.bebe?.[lang]}
      frase={evento.frase[lang]}
      subfrase={evento.subfrase?.[lang]}
      cierre={evento.cierre?.[lang]}
      slug={evento.slug}
      lang={lang}
      t={t}
      titulo={evento.titulo[lang]}
      padres={evento.padres}
      plantilla={evento.plantilla}
      fecha={evento.fecha}
      fechaNacimientoEstimada={evento.fechaNacimientoEstimada}
      lugar={evento.lugar}
    >
    <section id="gracias" className="social" aria-labelledby="wall-heading"><h2 id="wall-heading">{t.wall}</h2>{muro.length ? <ul>{muro.map(f => <li key={f.nombre}><strong>{f.nombre}</strong><p>{f.mensaje}</p></li>)}</ul> : <p>{t.emptyWall}</p>}</section>
    <VideoEvento slug={evento.slug} video={evento.video_url} live={evento.youtube_live_url} fecha={evento.fecha} lang={lang} t={t}/>
    <EstadoEvento slug={evento.slug} fecha={evento.fecha} inicial={estado} t={t}/>
    </Invitation>
    <footer className="footer"><a href="https://dennysh.com" rel="noopener">{t.footer}</a></footer>
  </main>;
}
