/** Política común para páginas, API y archivos servidos por Next/OpenNext. */
export const politicaContenido = [
  "default-src 'self'",
  // Next inserta scripts de arranque inline en App Router; no se permite eval.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self'",
  "img-src 'self' data: blob: https://i.ytimg.com",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src https://www.youtube-nocookie.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export const cabecerasSeguridad: Readonly<Record<string, string>> = {
  "Content-Security-Policy": politicaContenido,
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
};

export function aplicarCabecerasSeguridad(headers: Headers): void {
  for (const [nombre, valor] of Object.entries(cabecerasSeguridad)) headers.set(nombre, valor);
}
