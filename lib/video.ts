export function youtubeId(url?: string): string | null {
 if(!url) return null;
 try { const u = new URL(url); const id = u.hostname === "youtu.be" ? u.pathname.slice(1) : ["youtube.com","www.youtube.com","m.youtube.com"].includes(u.hostname) ? u.searchParams.get("v") ?? u.pathname.match(/^\/(?:live|embed)\/([^/]+)$/)?.[1] : null; return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null; } catch { return null; }
}
export function ventanaEvento(fecha: string, ahora: () => Date = () => new Date()) {
 const hoy = ahora();
 const dia = (d: Date) => new Intl.DateTimeFormat("en-CA",{timeZone:"America/Guayaquil",year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
 return {enVivo:hoy.getTime() >= new Date(fecha).getTime()-3600000, consultar:dia(hoy) === dia(new Date(fecha))};
}

// Guayaquil usa UTC-05:00 sin cambios estacionales. El plazo incluye la noche posterior.
export function consultarEstadoEvento(fecha: string, ahora: () => Date = () => new Date()): boolean {
 const inicio = new Date(fecha).getTime();
 const dia = new Intl.DateTimeFormat("en-CA", {timeZone:"America/Guayaquil",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(fecha));
 const inicioDia = new Date(`${dia}T00:00:00-05:00`).getTime();
 const instante = ahora().getTime();
 return instante >= inicioDia && instante < inicio + 86400000;
}
