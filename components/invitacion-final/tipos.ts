import type { Regalo } from "@/lib/esquema-evento";
import type { DiccionarioInvitacionFinal } from "@/lib/diccionario-invitacion-final";

/** Datos ya resueltos en el servidor para el idioma activo (todo serializable). */
export type DatosInvitacionFinal = {
  slug: string;
  lang: "es" | "en";
  padres: string; // "Dennys & Lisbeth"
  titulo: { principal: string; secundario: string };
  dia: string; // "31"
  mesAnio: string; // "DICIEMBRE · 2026"
  fechaLarga: string; // "31 de diciembre"
  hora: string; // "14:00"
  lugar?: string;
  mapa?: string;
  cierre?: string;
  regalos: Regalo[];
  /** Cómo llega el regalo. NUNCA lleva la dirección: esa solo llega del servidor junto con una reserva válida. */
  entrega?: { modo: "evento" | "direccion"; notas?: string };
  /** Aportes: solo lo público (QR y enlaces). Los datos de transferencia no viajan aquí; se piden al tocar "Mostrar datos". */
  aportes?: { deuna?: { qr: string; telefono?: string }; transferencia: boolean; paypal?: string; payphone?: string };
  /** Fotos de la galería ya en el idioma activo; sin `imagen` se muestra el marcador del original. */
  galeria: { imagen?: string; pie: string; marcador: string }[];
  dic: DiccionarioInvitacionFinal;
  /** `regalos`: la ruta /regalos abre el panel de la lista sobre la tarjeta ya abierta. */
  inicial: "invitacion" | "regalos";
};

export type Panel = "rsvp" | "gallery" | "gift" | null;
export type RetornoRegalos = "rsvp" | "gallery" | "invitation";
export type Respuesta = { nombre: string; asiste: boolean; acompanante: boolean };
export type Reserva = { id: string; token: string; giftId: string; monto: number; correo: string; amazon: string; vence: string };
export type DatosTransferencia = { banco: string; tipo: { es: string; en: string }; numero: string; titular: string; cedula?: string };
export type EstadoServidor = "disponible" | "reservado" | "parcialmente financiado" | "completado";
