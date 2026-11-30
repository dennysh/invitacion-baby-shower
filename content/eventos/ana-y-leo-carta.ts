import { catalogoBebe } from "@/content/catalogo-bebe";
import { esquemaEvento } from "@/lib/esquema-evento";
export default esquemaEvento.parse({
  regalos: catalogoBebe,
  slug: "ana-y-leo-carta", tipo: "baby_shower", padres: "Ana y Leo",
  titulo: { es: "¡Vamos a\nser papás!", en: "We are going\nto be parents!" },
  frase: { es: "Queremos celebrar contigo la llegada de nuestro bebé.", en: "We want to celebrate the arrival of our baby with you." },
  fecha: "2027-06-20T14:00:00-05:00", lugar: "Quito, Ecuador", plantilla: "carta", idioma: "es",
});
