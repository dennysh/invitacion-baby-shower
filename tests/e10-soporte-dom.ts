// Soporte de DOM mínimo para las pruebas de la vuelta 1 de ENCARGO 10 (no es un archivo de pruebas).
// Usa el arnés de soporte-hooks y añade lo que PanelRegalos y HojaAporte necesitan: useCallback,
// refs de host con querySelector/setAttribute/focus y un registro de los elementos enfocados.
import * as arnes from "./soporte-hooks";
import type { Host } from "./soporte-hooks";

export { useEffect, useState } from "./soporte-hooks";

export type NodoDom = {
  focus: () => void;
  setAttribute: () => void;
  removeAttribute: () => void;
  querySelector: () => NodoDom;
  contains: () => boolean;
};

/** Elementos a los que se llamó focus(), en orden. */
export const enfocados: NodoDom[] = [];
export function reiniciarFoco() {
  enfocados.length = 0;
}

function nodoDom(): NodoDom {
  const nodo: NodoDom = {
    focus: () => {
      enfocados.push(nodo);
    },
    setAttribute: () => undefined,
    removeAttribute: () => undefined,
    querySelector: () => nodoDom(),
    contains: () => false,
  };
  return nodo;
}

// Las refs de host reciben el objeto falso del arnés (con showModal); aquí se sustituye por nodoDom().
const controladas = new WeakSet<object>();
export function useRef(inicial: unknown): { current: unknown } {
  const ref = arnes.useRef(inicial);
  if (!controladas.has(ref)) {
    controladas.add(ref);
    let actual: unknown = ref.current;
    Object.defineProperty(ref, "current", {
      enumerable: true,
      configurable: true,
      get: () => actual,
      set: (valor: unknown) => {
        actual = valor && typeof valor === "object" && "showModal" in valor ? nodoDom() : valor;
      },
    });
  }
  return ref;
}

/** useCallback con memo por dependencias (el arnés no lo trae). */
export function useCallback<F extends (...args: never[]) => unknown>(fn: F, deps: readonly unknown[]): F {
  const memo = arnes.useRef(null) as { current: { deps: readonly unknown[]; fn: F } | null };
  const previo = memo.current;
  const cambio = !previo || previo.deps.length !== deps.length || deps.some((d, i) => !Object.is(d, previo.deps[i]));
  if (cambio) memo.current = { deps, fn };
  return (memo.current as { fn: F }).fn;
}

/** Simula un clic con un evento mínimo (currentTarget) para handlers que lo leen. */
export function pulsar(host: Host, evento: Record<string, unknown> = {}) {
  (host.props.onClick as ((e: unknown) => void) | undefined)?.({ currentTarget: nodoDom(), ...evento });
}

/** Deja correr los temporizadores de 0 ms y las promesas pendientes. */
export const turno = () => new Promise<void>((resolver) => setTimeout(resolver, 0));
