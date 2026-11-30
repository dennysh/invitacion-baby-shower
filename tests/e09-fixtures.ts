import dennys from "@/content/eventos/dennys-y-lisbeth";
import { esquemaEvento } from "@/lib/esquema-evento";

// Evento aislado para conservar cobertura de la plantilla osito-real tras el cambio del evento real.
export const eventoOsitoReal = esquemaEvento.parse({
  ...dennys,
  slug: "prueba-osito-real",
  plantilla: "osito-real",
  fechaNacimientoEstimada: "2027-03-14",
});
