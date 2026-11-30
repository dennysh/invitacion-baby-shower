// Herramienta de una sola vez: extrae el <style> del original de Dennys y lo escribe con selectores acotados a .if-root.
import postcss from 'postcss';
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const html = readFileSync(join(homedir(), 'planificacion/eventos/referencias/invitacion-final/invitacion-sin-embebidos.html'), 'utf8');
const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
const raiz = postcss.parse(css);
const P = '.if-root';

function prefijar(selector) {
  const s = selector.trim();
  if (s === ':root' || s === 'body') return P;
  if (s === '*') return `${P}, ${P} *, ${P} *::before, ${P} *::after`;
  if (s === '*::before') return `${P} *::before`;
  if (s === '*::after') return `${P} *::after`;
  // El h1 del original pasa a ser un div: la página lleva un h1 accesible aparte (clase sr-only).
  return `${P} ${s.replace('.masthead h1', '.masthead .masthead-title')}`;
}
const fuente = (v) => {
  if (!/font-family|font:/.test(v.prop)) return v.value;
  return v.value;
};

raiz.walkRules((regla) => {
  if (regla.parent && regla.parent.type === 'atrule' && /keyframes/.test(regla.parent.name)) return;
  const sel = regla.selectors;
  if (sel.length === 1 && sel[0].trim() === 'html, body') { regla.remove(); return; }
  if (regla.selector.trim() === 'html, body') { regla.remove(); return; }
  regla.selector = regla.selectors.map(prefijar).join(', ');
});
raiz.walkDecls((d) => {
  let v = d.value;
  if (d.prop === 'font-family' || d.prop === 'font') {
    // Great Vibes sustituye a Segoe Script / Brush Script MT (solo existen en Windows).
    v = v.replace(/"Great Vibes", "Segoe Script", "Brush Script MT", cursive/g, 'var(--if-vibes), cursive')
      .replace(/"Great Vibes", "Pinyon Script", "Segoe Script", cursive/g, 'var(--if-vibes), var(--if-pinyon), cursive')
      .replace(/"Segoe Script", "Brush Script MT", cursive/g, 'var(--if-vibes), cursive')
      .replace(/"Cormorant Garamond"/g, 'var(--if-cormorant)')
      .replace(/"Cinzel"/g, 'var(--if-cinzel)');
  }
  v = v.replace('url("img/01-fb57133c.jpg")', 'url("/assets/invitacion-final/escena-270.webp")');
  if (/--rsvp-background|--gift-background/.test(v)) v = v.replace(/,\s*var\(--(rsvp|gift)-background\)/, '');
  d.value = v;
});
let out = raiz.toString();
// Las variables --rsvp-background/--gift-background ya no se fijan desde JS (CSP): se escriben en el CSS.
writeFileSync('components/invitacion-final/invitacion-final.base.css', out);
console.log(out.length, 'bytes');
void fuente;
