import { describe, expect, it } from "vitest";
import { esquemaEvento } from "@/lib/esquema-evento";
import carta from "@/content/eventos/ana-y-leo-carta";
import cajita from "@/content/eventos/ana-y-leo-cajita";

const valido = {
  slug: "mi-evento",
  tipo: "baby_shower",
  padres: "Ana y Leo",
  titulo: { es: "Hola", en: "Hi" },
  frase: { es: "Hola", en: "Hi" },
  fecha: "2027-06-20T14:00:00-05:00",
  plantilla: "carta",
  idioma: "es",
};

describe("esquemaEvento (L1)", () => {
  it.each([
    ["carta", carta],
    ["cajita", cajita],
  ])("la configuración de ejemplo '%s' pasa el esquema", (_nombre, configuracion) => {
    expect(esquemaEvento.safeParse(configuracion).success).toBe(true);
  });

  it("acepta la configuración base de referencia", () => {
    expect(esquemaEvento.safeParse(valido).success).toBe(true);
  });

  it.each(["video", "", "Carta", "sobre"])("rechaza plantilla inválida '%s'", (plantilla) => {
    expect(esquemaEvento.safeParse({ ...valido, plantilla }).success).toBe(false);
  });

  it.each([
    ["formato día/mes/año", "20/06/2027 14:00"],
    ["solo fecha, sin hora", "2027-06-20"],
    ["texto libre", "no es una fecha"],
    ["sin zona horaria", "2027-06-20T14:00:00"],
    ["zona Z (UTC)", "2027-06-20T19:00:00Z"],
    ["otro offset (+01:00)", "2027-06-20T14:00:00+01:00"],
    ["basura después del offset", "2027-06-20T14:00:00-05:00x"],
    ["día inexistente (30 de febrero)", "2027-02-30T14:00:00-05:00"],
  ])("rechaza fecha mal formada o fuera de Ecuador: %s", (_motivo, fecha) => {
    expect(esquemaEvento.safeParse({ ...valido, fecha }).success).toBe(false);
  });

  it("rechaza un idioma fuera de es/en", () => {
    expect(esquemaEvento.safeParse({ ...valido, idioma: "fr" }).success).toBe(false);
  });
});
