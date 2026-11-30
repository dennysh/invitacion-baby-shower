// Componente de servidor: resuelve idioma y fechas y entrega al cliente solo datos simples.
import { InvitacionFinal } from "@/components/invitacion-final/invitacion-final";
import type { DatosInvitacionFinal } from "@/components/invitacion-final/tipos";
import { diccionariosInvitacionFinal } from "@/lib/diccionario-invitacion-final";
import type { Lang } from "@/lib/diccionarios";
import type { Evento } from "@/lib/esquema-evento";

const ZONA = "America/Guayaquil";

function galeria(evento: Evento, lang: Lang): DatosInvitacionFinal["galeria"] {
  const dic = diccionariosInvitacionFinal[lang];
  const padres = lang === "es" ? evento.padres : evento.padres.replace(/\s+y\s/, " & "); // el original dice "Dennys y Lisbeth" en este pie
  const porDefecto = [{ pie: dic.galPie1 }, { pie: dic.galPie2.replace("{padres}", padres) }, { pie: dic.galPie3 }];
  return (evento.galeria ?? porDefecto).map((f, i) => {
    const imagen = "imagen" in f ? f.imagen : undefined;
    return { imagen, pie: typeof f.pie === "string" ? f.pie : f.pie[lang], marcador: i === 0 ? dic.galEco : dic.galFoto };
  });
}

function aportes(evento: Evento): DatosInvitacionFinal["aportes"] {
  const a = evento.aportes;
  if (!a || !(a.deuna || a.transferencia || a.paypal || a.payphone)) return undefined;
  return { deuna: a.deuna, transferencia: !!a.transferencia, paypal: a.paypal, payphone: a.payphone };
}

export function datosInvitacionFinal(evento: Evento, lang: Lang, inicial: DatosInvitacionFinal["inicial"]): DatosInvitacionFinal {
  const fecha = new Date(evento.fecha);
  const locale = lang === "es" ? "es-EC" : "en-US";
  const partes = new Intl.DateTimeFormat(locale, { timeZone: ZONA, day: "numeric", month: "long", year: "numeric" }).formatToParts(fecha);
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  const hora = new Intl.DateTimeFormat(locale, { timeZone: ZONA, hour: lang === "es" ? "2-digit" : "numeric", minute: "2-digit", hour12: lang !== "es" }).format(fecha);
  const [principal, ...resto] = evento.titulo[lang].split(/\s*&\s*/);
  return {
    slug: evento.slug,
    lang,
    padres: evento.padres.replace(/\s+y\s/, " & "),
    titulo: { principal, secundario: resto.length ? `& ${resto.join(" & ")}` : "" },
    dia: parte("day"),
    mesAnio: `${parte("month").toLocaleUpperCase(locale)} · ${parte("year")}`,
    fechaLarga: new Intl.DateTimeFormat(locale, { timeZone: ZONA, day: "numeric", month: "long" }).format(fecha),
    hora,
    lugar: evento.lugar,
    mapa: evento.mapa,
    cierre: evento.cierre?.[lang],
    regalos: evento.regalos,
    entrega: { modo: evento.entrega?.modo ?? "evento", notas: evento.entrega?.notas?.[lang] },
    aportes: aportes(evento),
    galeria: galeria(evento, lang),
    dic: diccionariosInvitacionFinal[lang],
    inicial,
  };
}

export function PaginaInvitacionFinal({ evento, lang, inicial = "invitacion" }: { evento: Evento; lang: Lang; inicial?: DatosInvitacionFinal["inicial"] }) {
  return <InvitacionFinal datos={datosInvitacionFinal(evento, lang, inicial)} />;
}
