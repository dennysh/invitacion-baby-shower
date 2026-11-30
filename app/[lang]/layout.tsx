import localFont from "next/font/local";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Baskervville, Source_Sans_3 } from "next/font/google";
import "../globals.css";
import { esIdioma } from "@/lib/diccionarios";
import { esSitioPrueba } from "@/lib/site-mode";

const script = localFont({ src: "../../public/fonts/pinyon-script.woff2", variable: "--font-script", display: "swap" });
const serif = localFont({ src: "../../public/fonts/cormorant-garamond.woff2", variable: "--font-cormorant", display: "swap" });

const baskervville = Baskervville({ subsets: ["latin"], weight: ["400"], variable: "--font-baskervville", display: "swap" });
const sourceSans = Source_Sans_3({ subsets: ["latin"], variable: "--font-source-sans", display: "swap" });

export const metadata: Metadata = { description: "Una invitación especial" };

export default async function IdiomaLayout({ children, params }: Readonly<{ children: React.ReactNode; params: Promise<{ lang: string }> }>) {
  const { lang } = await params;
  if (!esIdioma(lang)) notFound();
  const prueba = await esSitioPrueba();
  return <html lang={lang}>{prueba && <head><meta name="robots" content="noindex" /></head>}<body className={`${baskervville.variable} ${sourceSans.variable} ${script.variable} ${serif.variable}`}>{prueba && <aside className="aviso-prueba" role="status">{lang === "en" ? "Test version: data is not saved" : "Versión de prueba: los datos no se guardan"}</aside>}{children}</body></html>;
}
