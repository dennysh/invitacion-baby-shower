// Fuentes autoalojadas con next/font/local (archivos woff2 latinos en ./fuentes, licencia SIL OFL; ver scripts/descargar-fuentes-invitacion-final.mjs).
// Ninguna petición a Google Fonts: la CSP (font-src 'self') no la permite. Solo se cargan en las rutas que usan esta plantilla.
import localFont from "next/font/local";

export const cormorant = localFont({ src: "./fuentes/cormorant-garamond-normal.woff2", weight: "300 700", style: "normal", display: "swap", variable: "--if-cormorant", fallback: ["Georgia", "Times New Roman", "serif"] });
// La cursiva solo se usa en la tarjeta abierta ("& Revelación"): no se precarga para no pesar en la entrada.
export const cormorantCursiva = localFont({ src: "./fuentes/cormorant-garamond-italic.woff2", weight: "300 700", style: "italic", display: "swap", variable: "--if-cormorant-i", fallback: ["Georgia", "serif"], preload: false });
export const cinzel = localFont({ src: "./fuentes/cinzel.woff2", weight: "400 900", display: "swap", variable: "--if-cinzel", fallback: ["Georgia", "serif"], preload: false });
export const greatVibes = localFont({ src: "./fuentes/great-vibes.woff2", weight: "400", display: "swap", variable: "--if-vibes" });
// Segunda opción de "Great Vibes" en el CSS original; no se precarga porque nunca llega a usarse.
export const pinyon = localFont({ src: "../../public/fonts/pinyon-script.woff2", weight: "400", display: "swap", variable: "--if-pinyon", preload: false });

export const clasesFuentes = [cormorant, cormorantCursiva, cinzel, greatVibes, pinyon].map((f) => f.variable).join(" ");
