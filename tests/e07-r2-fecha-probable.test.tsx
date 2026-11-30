import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Invitation } from "@/components/invitation";
import { FechaNacimientoEstimada } from "@/components/fecha-nacimiento-estimada";
import { diasHastaFechaEstimada } from "@/lib/cuenta-regresiva";
import { diccionarios, type Lang } from "@/lib/diccionarios";
import { esquemaEvento, type Evento } from "@/lib/esquema-evento";
import carta from "@/content/eventos/ana-y-leo-carta";
import cajita from "@/content/eventos/ana-y-leo-cajita";
import osoActual from "@/content/eventos/dennys-y-lisbeth";
import { eventoOsitoReal as oso } from "./e09-fixtures";
import { buscarTodos, clic, desmontar, montar, requerido, textoDe, type Host } from "./soporte-hooks";

// ENCARGO_07, ampliación de Dennys: además de la cuenta regresiva al baby shower (31-dic-2026),
// la invitación muestra la fecha probable de nacimiento, aproximada, con los días que faltan.

const { countdown } = vi.hoisted(() => ({ countdown: vi.fn<(props: Record<string, unknown>) => null>(() => null) }));

vi.mock("server-only", () => ({}));
vi.mock("react", async (importOriginal) => {
  const original = await importOriginal<typeof import("react")>();
  const arnes = await import("./soporte-hooks");
  return { ...original, useState: arnes.useState, useRef: arnes.useRef, useEffect: arnes.useEffect };
});
vi.mock("next/image", async () => {
  const { createElement } = await import("react");
  return { default: (props: { src: string; alt: string }) => createElement("img", { src: props.src, alt: props.alt }) };
});
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: (props: { href: string; className?: string; id?: string; children?: unknown }) =>
      createElement("a", { href: props.href, className: props.className, id: props.id }, props.children as never),
  };
});
vi.mock("@/components/countdown", () => ({ Countdown: countdown }));
vi.mock("@/components/participacion", () => ({ FormularioRsvp: () => null, ListaRegalos: () => null }));

// Hoy simulado: 22 de noviembre de 2026, mediodía en Ecuador. Faltan 112 días para el 14 de marzo de 2027.
const AHORA_SIMULADO = "2026-11-22T12:00:00-05:00";
const FECHA_PROBABLE = "2027-03-14";
let frames: Array<() => void> = [];

// Abrir el osito tarda 2,2 s (fundidos); el test avanza el reloj falso y después ejecuta los frames pendientes.
function abrirOso(host: Host) {
  clic(host);
  vi.advanceTimersByTime(2200);
  ejecutarFrames();
}

function ejecutarFrames() {
  for (const host of buscarTodos((h) => h.props.ref !== undefined)) {
    const ref = host.props.ref as { current?: Record<string, unknown> | null };
    if (ref.current && !("focus" in ref.current)) ref.current.focus = vi.fn();
  }
  const pendientes = frames;
  frames = [];
  pendientes.forEach((cb) => cb());
}

function montarEvento(evento: Evento, lang: Lang) {
  montar(() => (
    <Invitation
      slug={evento.slug}
      lang={lang}
      t={diccionarios[lang]}
      titulo={evento.titulo[lang]}
      padres={evento.padres}
      plantilla={evento.plantilla}
      fecha={evento.fecha}
      fechaNacimientoEstimada={evento.fechaNacimientoEstimada}
      lugar={evento.lugar}
      frase={evento.frase[lang]}
      saludo={evento.saludo?.[lang]}
      bebe={evento.bebe?.[lang]}
      subfrase={evento.subfrase?.[lang]}
      cierre={evento.cierre?.[lang]}
    />
  ));
}

const sobre = () => requerido(buscarTodos((h) => h.tipo === "button" && h.props["aria-label"] === diccionarios.es.bearEnvelope)[0], "sobre");

beforeEach(() => {
  frames = [];
  countdown.mockClear();
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.setSystemTime(new Date(AHORA_SIMULADO));
  vi.stubGlobal("window", { setInterval: vi.fn(() => 1), clearInterval: vi.fn() });
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
    frames.push(cb);
    return frames.length;
  });
});

afterEach(() => {
  desmontar();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("R2 · esquema: fecha probable de nacimiento opcional", () => {
  it("el evento del osito declara 2027-03-14 como fecha probable", () => {
    expect(osoActual.fechaNacimientoEstimada).toBeUndefined();
    expect(oso.fechaNacimientoEstimada).toBe(FECHA_PROBABLE);
  });

  it.each([
    ["carta", carta],
    ["cajita", cajita],
  ] as const)("el evento '%s' sin el campo sigue siendo válido", (_nombre, evento) => {
    expect(evento.fechaNacimientoEstimada).toBeUndefined();
    expect(esquemaEvento.safeParse(evento).success).toBe(true);
  });

  it.each(["2027-03-14", "2027-12-01"])("acepta la fecha ISO %s", (fecha) => {
    expect(esquemaEvento.safeParse({ ...oso, fechaNacimientoEstimada: fecha }).success).toBe(true);
  });

  it.each(["14/03/2027", "2027-3-14", "2027-02-30", "marzo 2027"])("rechaza el formato o la fecha inválida '%s'", (fecha) => {
    expect(esquemaEvento.safeParse({ ...oso, fechaNacimientoEstimada: fecha }).success).toBe(false);
  });
});

describe("R2 · días restantes con calendario de Ecuador", () => {
  it.each([
    ["2026-11-22T12:00:00-05:00", 112],
    // 23:59 del 22 en Ecuador ya es 23 de noviembre en UTC: el cálculo sigue usando el día de Ecuador.
    ["2026-11-22T23:59:00-05:00", 112],
    ["2026-11-23T00:01:00-05:00", 111],
    ["2027-03-13T23:59:00-05:00", 1],
    ["2027-03-14T00:00:00-05:00", 0],
    ["2027-03-20T10:00:00-05:00", 0],
  ])("con la hora simulada %s faltan %i días", (ahora, esperado) => {
    expect(diasHastaFechaEstimada(FECHA_PROBABLE, Date.parse(ahora))).toBe(esperado);
  });
});

describe("R2 · fecha probable en la invitación abierta", () => {
  it("ES: 'Fecha probable de nacimiento: 14 de marzo de 2027', aproximada, con los días que faltan", () => {
    montarEvento(oso, "es");
    abrirOso(sobre());
    const texto = textoDe();
    expect(texto).toContain("Fecha probable de nacimiento: 14 de marzo de 2027");
    expect(texto).toContain(diccionarios.es.dueApproximate);
    expect(texto).toContain("Faltan 112 días para la fecha estimada.");
  });

  it("EN: 'Estimated due date: March 14, 2027', aproximada, con los días que faltan", () => {
    montarEvento(oso, "en");
    abrirOso(requerido(buscarTodos((h) => h.tipo === "button" && h.props["aria-label"] === diccionarios.en.bearEnvelope)[0], "sobre EN"));
    const texto = textoDe();
    expect(texto).toContain("Estimated due date: March 14, 2027");
    expect(texto).toContain(diccionarios.en.dueApproximate);
    expect(texto).toContain("112 days until the estimated date.");
  });

  it("la indicación de aproximada existe en ambos idiomas y dice que la llegada puede variar", () => {
    expect(diccionarios.es.dueApproximate).toMatch(/aproximada/i);
    expect(diccionarios.es.dueApproximate).toMatch(/puede variar/i);
    expect(diccionarios.en.dueApproximate).toMatch(/approximate/i);
    expect(diccionarios.en.dueApproximate).toMatch(/may vary/i);
  });

  it("cuando la fecha estimada llega, deja de decir 'Faltan' y lo indica", () => {
    vi.setSystemTime(new Date("2027-03-14T12:00:00-05:00"));
    montarEvento(oso, "es");
    abrirOso(sobre());
    const texto = textoDe();
    expect(texto).toContain(diccionarios.es.dueReached);
    expect(texto).not.toContain("Faltan");
  });

  it("la cuenta regresiva al baby shower sigue (31 de diciembre de 2026, Barrio La Loma)", () => {
    montarEvento(oso, "es");
    abrirOso(sobre());
    expect(countdown).toHaveBeenCalled();
    expect(countdown.mock.calls[0][0]).toMatchObject({ fecha: "2026-12-31T14:00:00-05:00", lugar: "Barrio La Loma" });
  });

  it("un evento sin fechaNacimientoEstimada (carta) no muestra la fecha probable", () => {
    montarEvento(carta, "es");
    clic(requerido(buscarTodos((h) => h.tipo === "button" && h.props["aria-label"] === diccionarios.es.openCard)[0], "sello carta"));
    ejecutarFrames();
    expect(textoDe()).not.toContain(diccionarios.es.dueDate);
    expect(textoDe()).not.toContain(diccionarios.es.dueApproximate);
  });
});

describe("R2 · componente FechaNacimientoEstimada", () => {
  it("calcula los días con la fecha del reloj y los actualiza cada minuto (intervalo de 60 s)", () => {
    const intervalo = vi.fn(() => 1);
    vi.stubGlobal("window", { setInterval: intervalo, clearInterval: vi.fn() });
    montar(() => <FechaNacimientoEstimada fecha={FECHA_PROBABLE} lang="es" t={diccionarios.es} />);
    expect(textoDe()).toContain("Faltan 112 días para la fecha estimada.");
    expect(intervalo).toHaveBeenCalledWith(expect.any(Function), 60000);
  });

  it("con un solo día restante usa el singular: 'Falta 1 día…' (ES)", () => {
    vi.setSystemTime(new Date("2027-03-13T12:00:00-05:00"));
    montar(() => <FechaNacimientoEstimada fecha={FECHA_PROBABLE} lang="es" t={diccionarios.es} />);
    const texto = textoDe();
    expect(texto).toContain(diccionarios.es.dueDayOne);
    expect(texto).toContain("Falta 1 día para la fecha estimada.");
    expect(texto).not.toContain("Faltan 1 días");
  });

  it("con un solo día restante usa el singular: '1 day until…' (EN)", () => {
    vi.setSystemTime(new Date("2027-03-13T12:00:00-05:00"));
    montar(() => <FechaNacimientoEstimada fecha={FECHA_PROBABLE} lang="en" t={diccionarios.en} />);
    const texto = textoDe();
    expect(texto).toContain(diccionarios.en.dueDayOne);
    expect(texto).toContain("1 day until the estimated date.");
    expect(texto).not.toContain("1 days");
  });

  it("usa la fecha en la zona de Ecuador aunque el reloj esté en UTC a otro día", () => {
    vi.setSystemTime(new Date("2026-11-23T04:30:00Z")); // 22 de noviembre, 23:30 en Ecuador
    montar(() => <FechaNacimientoEstimada fecha={FECHA_PROBABLE} lang="es" t={diccionarios.es} />);
    expect(textoDe()).toContain("Faltan 112 días para la fecha estimada.");
  });
});
