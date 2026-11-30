export async function register() {
 if(process.env.NEXT_RUNTIME === "nodejs") {
  const { validarBackend } = await import("@/lib/datos");
  validarBackend();
  const { validarPagos } = await import("@/lib/pagos/config");
  validarPagos();
 }
}
