import "server-only";
export function correoAnfitrion(slug: string): string {
  if (!["ana-y-leo-carta", "ana-y-leo-cajita", "dennys-y-lisbeth"].includes(slug)) throw new Error("Evento desconocido");
  return "regalos@example.com";
}
