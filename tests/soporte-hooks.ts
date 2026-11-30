// Arnés mínimo de hooks para probar componentes de cliente sin DOM (no es un archivo de pruebas).
// El archivo de prueba sustituye useState, useRef y useEffect del módulo "react" por las funciones
// de este archivo (vi.mock). Fuera de montar() —por ejemplo con renderToStaticMarkup— se comportan
// como en el servidor: el estado es el inicial, la ref es { current: inicial } y los efectos no corren.
// Este archivo no importa "react" a propósito: así no hay ciclo con el mock.

type Props = Record<string, unknown>;
type Elemento = { type: unknown; props: Props };
export type Host = { tipo: string; props: Props; hijos: Array<Host | string> };
type Efecto = { deps?: readonly unknown[]; limpieza?: () => void };
type Marco = { valores: unknown[]; efectos: Efecto[]; indice: number };
type Estado = {
  marcos: Map<string, Marco>;
  visitados: Set<string>;
  actual: Marco | null;
  pendientes: Array<() => void>;
  renderizando: boolean;
  sucio: boolean;
  raiz: (() => unknown) | null;
  arbol: Array<Host | string>;
};

const FRAGMENTO = Symbol.for("react.fragment");
const nuevoEstado = (): Estado => ({
  marcos: new Map(),
  visitados: new Set(),
  actual: null,
  pendientes: [],
  renderizando: false,
  sucio: false,
  raiz: null,
  arbol: [],
});
let estado = nuevoEstado();

function esElemento(nodo: unknown): nodo is Elemento {
  return typeof nodo === "object" && nodo !== null && "type" in nodo && "props" in nodo;
}

function nodoFalso() {
  return { showModal: () => undefined, close: () => undefined, focus: () => undefined, contentWindow: { postMessage: () => undefined } };
}

export function useState(inicial: unknown): [unknown, (nuevo: unknown) => void] {
  const valorInicial = () => (typeof inicial === "function" ? (inicial as () => unknown)() : inicial);
  const marco = estado.actual;
  if (!marco) return [valorInicial(), () => undefined];
  const i = marco.indice++;
  if (!(i in marco.valores)) marco.valores[i] = valorInicial();
  const set = (nuevo: unknown) => {
    const previo = marco.valores[i];
    const siguiente = typeof nuevo === "function" ? (nuevo as (p: unknown) => unknown)(previo) : nuevo;
    if (Object.is(previo, siguiente)) return;
    marco.valores[i] = siguiente;
    pedirRenderizado();
  };
  return [marco.valores[i], set];
}

export function useRef(inicial: unknown): { current: unknown } {
  const marco = estado.actual;
  if (!marco) return { current: inicial };
  const i = marco.indice++;
  if (!(i in marco.valores)) marco.valores[i] = { current: inicial };
  return marco.valores[i] as { current: unknown };
}

export function useEffect(fn: () => void | (() => void), deps?: readonly unknown[]): void {
  const marco = estado.actual;
  if (!marco) return;
  const i = marco.indice++;
  const previo = marco.efectos[i];
  const cambio =
    !previo || !deps || !previo.deps || deps.length !== previo.deps.length || deps.some((d, k) => !Object.is(d, previo.deps?.[k]));
  marco.efectos[i] = { deps, limpieza: previo?.limpieza };
  if (!cambio) return;
  estado.pendientes.push(() => {
    marco.efectos[i].limpieza?.();
    const limpieza = fn();
    marco.efectos[i].limpieza = typeof limpieza === "function" ? limpieza : undefined;
  });
}

function pedirRenderizado() {
  if (estado.renderizando) estado.sucio = true;
  else renderizar();
}

function expandirComponente(componente: (p: Props) => unknown, props: Props, ruta: string): Array<Host | string> {
  const marco = estado.marcos.get(ruta) ?? { valores: [], efectos: [], indice: 0 };
  estado.marcos.set(ruta, marco);
  estado.visitados.add(ruta);
  marco.indice = 0;
  const previo = estado.actual;
  estado.actual = marco;
  let salida: unknown;
  try {
    salida = componente(props);
  } finally {
    estado.actual = previo;
  }
  return expandir(salida, `${ruta}.c`);
}

// Convierte el árbol de elementos en un árbol de elementos del DOM: los componentes se ejecutan y
// sus refs de host reciben un objeto falso (showModal, contentWindow) para poder probar la lógica.
function expandir(nodo: unknown, ruta: string): Array<Host | string> {
  if (nodo === null || nodo === undefined || typeof nodo === "boolean") return [];
  if (typeof nodo === "string" || typeof nodo === "number") return [String(nodo)];
  if (Array.isArray(nodo)) return nodo.flatMap((hijo, i) => expandir(hijo, `${ruta}.${i}`));
  if (!esElemento(nodo)) return [];
  const { type, props } = nodo;
  if (type === FRAGMENTO) return expandir(props.children, `${ruta}.f`);
  if (typeof type === "function") return expandirComponente(type as (p: Props) => unknown, props, ruta);
  if (typeof type !== "string") return [];
  const { children, ...resto } = props;
  const ref = resto.ref as { current?: unknown } | undefined;
  if (ref && typeof ref === "object" && ref.current == null) ref.current = nodoFalso();
  return [{ tipo: type, props: resto, hijos: expandir(children, `${ruta}.h`) }];
}

function renderizar() {
  if (!estado.raiz) return;
  estado.renderizando = true;
  try {
    for (let vuelta = 0; vuelta < 50; vuelta++) {
      estado.sucio = false;
      estado.visitados = new Set();
      estado.pendientes = [];
      estado.arbol = expandir(estado.raiz(), "r");
      // Componentes que dejaron de renderizarse: se limpian sus efectos y se olvida su estado.
      for (const [ruta, marco] of estado.marcos) {
        if (estado.visitados.has(ruta)) continue;
        marco.efectos.forEach((efecto) => efecto.limpieza?.());
        estado.marcos.delete(ruta);
      }
      const pendientes = estado.pendientes;
      estado.pendientes = [];
      pendientes.forEach((ejecutar) => ejecutar());
      if (!estado.sucio) return;
    }
  } finally {
    estado.renderizando = false;
  }
}

/** Monta el componente raíz; `raiz` se vuelve a evaluar en cada render (útil para cambiar props). */
export function montar(raiz: () => unknown): { actualizar: () => void } {
  desmontar();
  estado = nuevoEstado();
  estado.raiz = raiz;
  renderizar();
  return { actualizar: () => renderizar() };
}

export function desmontar() {
  for (const marco of estado.marcos.values()) marco.efectos.forEach((efecto) => efecto.limpieza?.());
  estado = nuevoEstado();
}

export function arbol(): Array<Host | string> {
  return estado.arbol;
}

export function textoDe(nodos: Array<Host | string> = estado.arbol): string {
  return nodos.map((nodo) => (typeof nodo === "string" ? nodo : textoDe(nodo.hijos))).join("");
}

export function buscarTodos(pred: (host: Host) => boolean, nodos: Array<Host | string> = estado.arbol): Host[] {
  return nodos.flatMap((nodo) => {
    if (typeof nodo === "string") return [];
    return [...(pred(nodo) ? [nodo] : []), ...buscarTodos(pred, nodo.hijos)];
  });
}

export function requerido(host: Host | undefined, descripcion: string): Host {
  if (!host) throw new Error(`No se encontró: ${descripcion}`);
  return host;
}

/** Simula un clic: ejecuta el onClick del elemento tal como lo haría el navegador. */
export function clic(host: Host) {
  (host.props.onClick as (() => void) | undefined)?.();
}
