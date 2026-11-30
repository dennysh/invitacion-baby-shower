import type { RefObject } from "react";
import Image from "next/image";
import type { Lang, Textos } from "@/lib/diccionarios";

function Ramita({ className = "" }: { className?: string }) {
  return <svg className={`oso-sprig ${className}`} viewBox="0 0 120 100" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="1.3"><path d="M56 96Q70 48 52 4M61 72Q31 55 12 32M64 55Q91 40 108 13M60 35L28 13"/></g><g fill="currentColor" opacity=".75"><path d="M52 25Q28 11 52 2Q66 17 52 25M43 57Q14 58 13 32Q37 33 43 57M63 56Q76 22 102 16Q99 42 63 56M58 39Q30 40 28 13Q49 18 58 39M64 75Q89 49 108 57Q92 77 64 75M57 87Q31 86 30 67Q50 66 57 87"/></g></svg>;
}

type Props = {
  abierta: boolean; toggle: (open: boolean) => void; lang: Lang; t: Textos;
  padres: string; fecha: string; lugar?: string; saludo?: string; bebe?: string;
  frase: string; subfrase?: string; cierre?: string;
  titleRef: RefObject<HTMLHeadingElement | null>; coverRef: RefObject<HTMLButtonElement | null>;
};
export function PortadaOso({ abierta, toggle, lang, t, padres, fecha, lugar, saludo, bebe, frase, subfrase, cierre, titleRef, coverRef }: Props) {
  const locale = lang === "es" ? "es-EC" : "en-US";
  const date = new Date(fecha);
  const options = { timeZone: "America/Guayaquil" };
  const day = new Intl.DateTimeFormat(locale, { ...options, day: "numeric" }).format(date);
  const month = new Intl.DateTimeFormat(locale, { ...options, month: "long" }).format(date);
  const time = new Intl.DateTimeFormat(locale, { ...options, hour: "numeric", minute: "2-digit", hour12: true }).format(date).replace(/\s/g, " ");
  const names = lang === "en" ? padres.replace(/\s+y\s/, " and ") : padres;
  return <div className="oso-experience">
    <p className="oso-eyebrow">{t.bearEyebrow}</p>
    <div className={`oso-stage ${abierta ? "oso-open" : ""}`}>
      <span className="oso-spark one" aria-hidden="true">✧</span><span className="oso-spark two" aria-hidden="true">✦</span><span className="oso-spark three" aria-hidden="true">✧</span>
      <article id="oso-invitacion" className="oso-card" aria-hidden={!abierta} inert={!abierta} aria-label={t.occasion}>
        <svg className="oso-frame" viewBox="0 0 600 750" preserveAspectRatio="none" aria-hidden="true"><path d="M280 22C220 35 197 3 130 23S48 42 27 31S9 56 30 37C-2 102 16 147 29 198S8 289 23 350S31 426 17 491S42 586 20 659S36 738 95 725S192 749 266 729S363 746 433 728S537 742 573 718S600 741 579 733C553 724 592 671 579 612S591 526 576 465S600 380 580 314S569 229 581 164S602 52 575 28S480 39 427 22S347 17 320 23"/></svg>
        <Ramita className="top"/><Ramita className="left"/><Ramita className="right"/>
        <svg className="oso-moon" viewBox="0 0 100 100" aria-hidden="true"><path d="M48 8C104 22 101 83 42 87C81 66 78 34 48 8Z" fill="none" stroke="currentColor"/><path d="M23 30v16m-8-8h16M12 63v12m-6-6h12M35 82v10m-5-5h10" stroke="currentColor"/></svg>
        <div className="oso-copy">
          <h1 ref={titleRef} tabIndex={-1}><span className="oso-hello oso-script">{saludo}</span>{" "}<span className="oso-baby">{bebe}</span></h1>
          <p className="oso-occasion">{t.occasion}</p>
          <svg className="oso-heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C-8 7 6-4 12 6C18-4 32 7 12 21" fill="currentColor"/></svg>
          <p className="oso-parents oso-script">{names}</p><Ramita className="divider"/>
          <p className="oso-quote">{frase}</p><p className="oso-message">{subfrase}</p>
          <dl className="oso-details"><div><dt className="sr-only">{t.date}</dt><dd><time dateTime={fecha}>{lang === "en" && <span>{month}</span>}<strong>{day}</strong>{lang === "es" && <span>de {month}</span>}</time></dd></div><div><dt className="sr-only">{t.time}</dt><dd><time dateTime={fecha}>{time}</time></dd></div><div><dt className="sr-only">{t.place}</dt><dd>{lugar}</dd></div></dl>
        </div>
        <div className="oso-bottom"><Image className="oso-corner-bear" src="/assets/oso.webp" alt="" width={760} height={695} unoptimized /><p className="oso-closing oso-script">{cierre}</p></div>
      </article>
      <div className="oso-welcome" aria-hidden={abierta} inert={abierta}>
        <span aria-hidden="true">✧</span><p className="oso-tiny">{t.bearSurprise}</p>
        <h1>{t.bearWelcome}</h1><p className="oso-script">{names}</p>
      </div>
      <div className="oso-bear"><div className="oso-bear-inner">
        <Image src="/assets/oso.webp" alt={t.bearAlt} width={760} height={695} priority unoptimized />
        <button type="button" className="oso-envelope" aria-label={t.bearEnvelope} aria-expanded={abierta} aria-controls="oso-invitacion" onClick={() => toggle(true)} inert={abierta}/>
      </div></div>
      <div className="oso-prompt" aria-hidden={abierta} inert={abierta}><button ref={coverRef} type="button" aria-controls="oso-invitacion" aria-expanded={abierta} onClick={() => toggle(true)}>{t.bearOpen}</button><p>{t.bearHint}</p></div>
    </div>
  </div>;
}
