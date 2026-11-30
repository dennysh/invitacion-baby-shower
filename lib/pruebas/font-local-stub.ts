// Solo para Vitest (alias en vitest.config.mts): next/font/local solo funciona dentro del compilador de Next.
// Las pruebas que importan páginas sin mockearlo reciben este reemplazo; las que lo mockean siguen usando su mock.
export default function localFont() {
  return { className: "font-local", variable: "font-local", style: { fontFamily: "serif" } };
}
