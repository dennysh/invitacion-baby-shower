// El <html lang> lo pone app/[lang]/layout.tsx, según el idioma de la ruta.
export default function RaizLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
