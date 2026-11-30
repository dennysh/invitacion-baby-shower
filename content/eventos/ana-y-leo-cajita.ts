import { catalogoBebe } from "@/content/catalogo-bebe";
import { esquemaEvento } from "@/lib/esquema-evento";
export default esquemaEvento.parse({
  regalos: catalogoBebe,
  slug: "ana-y-leo-cajita", tipo: "baby_shower", padres: "Ana y Leo",
  titulo: { es: "Un bebé\nen camino", en: "A baby is\non the way" },
  frase: { es: "Una nueva aventura comienza. ¡Acompáñanos!", en: "A new adventure begins. Join us!" },
  fecha: "2027-06-20T14:00:00-05:00", lugar: "Quito, Ecuador", plantilla: "cajita", idioma: "es",
});
