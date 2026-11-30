import { z } from "zod";

const fechaConZona = z.string().datetime({ offset: true }).refine((v) => v.includes("-05:00") || v.includes("America/Guayaquil"), "La fecha debe indicar la zona de Ecuador (-05:00)");
const bilingue = z.object({ es: z.string().min(1), en: z.string().min(1) });

/** Lista permitida (estricta) de dominios por farmacia: solo https, sin credenciales ni puerto, nombre de host exacto (con o sin www). */
export const dominiosFarmacia = {
  fybeca: ["fybeca.com", "www.fybeca.com"],
  pharmacys: ["pharmacys.com.ec", "www.pharmacys.com.ec"],
  "cruz-azul": ["farmaciascruzazul.ec", "www.farmaciascruzazul.ec"],
  medicity: ["farmaciasmedicity.com", "www.farmaciasmedicity.com"],
} as const;
export type Farmacia = keyof typeof dominiosFarmacia;
export const farmacias = Object.keys(dominiosFarmacia) as [Farmacia, ...Farmacia[]];

/** https, sin usuario/contraseña ni puerto, y con el host exacto en la lista (el análisis es el mismo que hace el navegador). */
export function urlHttpsEnLista(valor: string, hosts: readonly string[]): boolean {
  try {
    const u = new URL(valor);
    return u.protocol === "https:" && u.username === "" && u.password === "" && u.port === "" && hosts.includes(u.hostname);
  } catch { return false; }
}
const urlEn = (hosts: readonly string[]) => z.string().max(2000).refine((v) => urlHttpsEnLista(v, hosts), "Dominio no permitido");
// Cada farmacia solo admite SU dominio (una URL de Fybeca no puede apuntar a otra tienda).
const esquemaTienda = z.object({ farmacia: z.enum(farmacias), url: z.string().max(2000) }).strict()
  .refine((t) => urlHttpsEnLista(t.url, dominiosFarmacia[t.farmacia]), { message: "Dominio no permitido para esa farmacia", path: ["url"] });
export type Tienda = z.infer<typeof esquemaTienda>;

export const esquemaRegalo = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/), nombre: z.object({ es: z.string(), en: z.string() }),
  precio: z.number().nonnegative(), tipo: z.enum(["producto", "efectivo"]), amazon: z.string().url().optional(), imagen: z.string().optional(),
  // Opcionales, usados por la plantilla invitacion-final (detalle bajo el nombre, categoría del filtro, texto alternativo de la foto).
  detalle: z.object({ es: z.string(), en: z.string() }).optional(),
  categoria: z.enum(["panales", "alimentacion", "ropa", "higiene", "accesorios"]).optional(),
  imagenAlt: z.object({ es: z.string(), en: z.string() }).optional(),
  /** Búsquedas o productos en farmacias de Ecuador (botones "Comprar en…" de la hoja de reserva, solo tras reservar). */
  tiendas: z.array(esquemaTienda).max(4).refine((t) => new Set(t.map((x) => x.farmacia)).size === t.length, "Farmacia repetida").optional(),
});
export type Regalo = z.infer<typeof esquemaRegalo>;
export const hostsPaypal = ["paypal.me", "www.paypal.me"] as const;
export const hostsPayphone = ["payphone.app", "www.payphone.app", "pay.payphonetodoesposible.com"] as const;
/** Cómo llega el regalo. La dirección real NO va en el repositorio: se lee en el servidor de ENTREGA_DIRECCION_<SLUG> (ver docs/DESPLIEGUE.md). */
export const esquemaEntrega = z.object({
  modo: z.enum(["evento", "direccion"]).default("evento"),
  direccion: z.string().trim().min(5).max(300).optional(),
  notas: bilingue.optional(),
}).strict();
export type Entrega = z.infer<typeof esquemaEntrega>;
/** Aportes en dinero por enlace o QR (sin credenciales ni API). */
export const esquemaAportes = z.object({
  paypal: urlEn(hostsPaypal).refine((v) => new URL(v).pathname.length > 1, "Falta el usuario de paypal.me").optional(),
  payphone: urlEn(hostsPayphone).optional(),
  deuna: z.object({
    qr: z.string().regex(/^\/assets\/(?!\.{1,2}(?:\/|$))[\w-][\w.-]*(?:\/(?!\.{1,2}(?:\/|$))[\w-][\w.-]*)*\.(?:png|webp|jpg)$/),
    telefono: z.string().regex(/^\+?[0-9 ]{7,16}$/).optional(),
  }).strict().optional(),
  transferencia: z.object({
    banco: z.string().min(1).max(60), tipo: bilingue,
    numero: z.string().regex(/^[0-9-]{4,30}$/), titular: z.string().min(1).max(80), cedula: z.string().regex(/^[0-9]{10,13}$/).optional(),
  }).strict().optional(),
}).strict();
export type Aportes = z.infer<typeof esquemaAportes>;

export const esquemaEvento = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  tipo: z.literal("baby_shower"),
  padres: z.string().min(1),
  titulo: z.object({ es: z.string().min(1), en: z.string().min(1) }),
  frase: z.object({ es: z.string().min(1), en: z.string().min(1) }),
  saludo: z.object({ es: z.string().min(1), en: z.string().min(1) }).optional(),
  bebe: z.object({ es: z.string().min(1), en: z.string().min(1) }).optional(),
  subfrase: z.object({ es: z.string().min(1), en: z.string().min(1) }).optional(),
  cierre: z.object({ es: z.string().min(1), en: z.string().min(1) }).optional(),
  fecha: fechaConZona,
  fechaNacimientoEstimada: z.iso.date().optional(),
  regalos: z.array(esquemaRegalo).default([]),
  video_url: z.string().url().optional(),
  youtube_live_url: z.string().url().optional(),
  lugar: z.string().optional(),
  /** Enlace de Google Maps del botón "Ver ubicación" (plantilla invitacion-final). */
  mapa: z.string().url().optional(),
  /**
   * Galería "Nuestra dulce espera" (plantilla invitacion-final). `imagen` es la ruta BASE sin extensión ni ancho que deja
   * scripts/optimizar-galeria.mjs (p. ej. "/assets/invitacion-final/galeria/01-primera"); sin `imagen` se ve el marcador del original.
   */
  galeria: z.array(z.object({
    imagen: z.string().regex(/^\/assets\/(?!\.{1,2}(?:\/|$))[\w-][\w.-]*(?:\/(?!\.{1,2}(?:\/|$))[\w-][\w.-]*)*$/).optional(),
    pie: z.object({ es: z.string().min(1), en: z.string().min(1) }),
  })).optional(),
  /** Modo de entrega de los regalos (por defecto "evento"). */
  entrega: esquemaEntrega.optional(),
  /** Aportes en dinero (tarjeta "Aporte para el bebé"). Sin este campo, la tarjeta no aparece. */
  aportes: esquemaAportes.optional(),
  plantilla: z.enum(["carta", "cajita", "oso", "osito-real", "invitacion-final"]),
  idioma: z.enum(["es", "en"]),
});
export type Evento = z.infer<typeof esquemaEvento>;
