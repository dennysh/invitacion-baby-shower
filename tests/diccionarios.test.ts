import { describe, expect, it } from "vitest";
import { diccionarios } from "@/lib/diccionarios";

describe("diccionarios (L2)", () => {
  it("es y en tienen exactamente las mismas claves", () => {
    expect(Object.keys(diccionarios.en).sort()).toEqual(Object.keys(diccionarios.es).sort());
  });

  it.each(["es", "en"] as const)("no hay textos vacíos ni no-string en '%s'", (lang) => {
    for (const [clave, texto] of Object.entries(diccionarios[lang])) {
      expect(typeof texto, `clave ${clave}`).toBe("string");
      expect(texto.trim(), `clave ${clave}`).not.toBe("");
    }
  });
});
