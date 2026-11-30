export type CuentaRegresiva = { dias: number; horas: number; minutos: number; segundos: number; terminada: boolean };
export function calcularCuentaRegresiva(fechaIso: string, ahoraMs: number): CuentaRegresiva {
  const restante = Math.max(0, new Date(fechaIso).getTime() - ahoraMs);
  const total = Math.floor(restante / 1000);
  return { dias: Math.floor(total / 86400), horas: Math.floor((total % 86400) / 3600), minutos: Math.floor((total % 3600) / 60), segundos: total % 60, terminada: restante === 0 };
}

/** Días de calendario en la zona del evento; una fecha probable no tiene hora. */
export function diasHastaFechaEstimada(fecha: string, ahoraMs: number): number {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(ahoraMs));
  const parte = (tipo: string) => Number(partes.find(p => p.type === tipo)!.value);
  const hoy = Date.UTC(parte("year"), parte("month") - 1, parte("day"));
  return Math.max(0, Math.round((Date.parse(`${fecha}T00:00:00Z`) - hoy) / 86400000));
}
