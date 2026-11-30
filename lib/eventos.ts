import carta from "@/content/eventos/ana-y-leo-carta";
import cajita from "@/content/eventos/ana-y-leo-cajita";
import oso from "@/content/eventos/dennys-y-lisbeth";
export const eventos = [carta, cajita, oso];
export function buscarEvento(slug: string) { return eventos.find((evento) => evento.slug === slug); }
