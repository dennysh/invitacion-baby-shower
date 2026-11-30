// Verificación manual del flujo de pagos con la pasarela simulada, sin servidor ni credenciales.
// Uso: npx tsx --conditions=react-server scripts/prueba-pagos.ts
process.env.DATA_BACKEND = "memoria";
process.env.PAYMENTS_PROVIDER = "simulada";

const json = (b: unknown) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const S = "ana-y-leo-carta";

async function main() {
  const http = await import("../lib/pagos/http");
  const { obtenerRepositorio } = await import("../lib/datos");
  const { buscarEvento } = await import("../lib/eventos");
  const { validarPagos } = await import("../lib/pagos/config");
  const repo = obtenerRepositorio();
  const evento = buscarEvento(S)!;
  const estado = async (id: string) => (await (await http.manejarEstadoPago(id)).json()).estado;
  const regalo = async (id: string) => { const g = (await repo.listarRegalos(S, evento.regalos)).find(x => x.id === id)!; return `${g.estado} aportado=${g.aportado ?? 0}`; };
  async function pagar(gift: string, monto: number, accion: "pagar" | "cancelar" = "pagar") {
    const r = await http.manejarCrearPago(new Request("http://x/api", json({ gift_id: gift, nombre: "Marta", monto, proveedor: "paypal", lang: "es" })), S);
    const cuerpo = await r.json();
    console.log(`crear ${gift} ${monto} ->`, r.status, JSON.stringify(cuerpo));
    if (r.status !== 201) return;
    console.log("  antes:", await estado(cuerpo.id));
    const a = await http.manejarAccionSimulada(new Request("http://x/api", json({ accion })), cuerpo.id);
    console.log(`  ${accion}:`, a.status, "| después:", await estado(cuerpo.id));
    const a2 = await http.manejarAccionSimulada(new Request("http://x/api", json({ accion })), cuerpo.id);
    console.log("  repetir:", a2.status);
  }
  console.log("monitor (precio 70) inicial:", await regalo("monitor"));
  await pagar("monitor", 21); console.log("monitor:", await regalo("monitor"));
  await pagar("monitor", 50); console.log("monitor (50 > falta 49):", await regalo("monitor"));
  await pagar("monitor", 49); console.log("monitor:", await regalo("monitor"));
  await pagar("aporte", 5); await pagar("aporte", 4); await pagar("aporte", 2001);
  console.log("aporte (efectivo):", await regalo("aporte"));
  await pagar("panales", 10, "cancelar"); console.log("panales tras cancelar:", await regalo("panales"));
  console.log("muro:", JSON.stringify(await repo.listarMuro(S)));
  const sinFirma = await http.manejarWebhook(new Request("http://x/api/pagos/webhook/simulada", json({ tipo: "pagado", pagoId: "x", idEvento: "e" })), "simulada");
  console.log("webhook sin firma:", sinFirma.status);
  // Idempotencia: el mismo webhook firmado dos veces → una sola contribución.
  const { firmarEventoSimulado } = await import("../lib/pagos/simulada");
  const r = await http.manejarCrearPago(new Request("http://x/api", json({ gift_id: "coche", nombre: "Luis", monto: 18, proveedor: "payphone", lang: "en" })), S);
  const pago = (await r.json()).id as string;
  const cuerpo = JSON.stringify({ tipo: "pagado", pagoId: pago, monto: 18, moneda: "USD", idEvento: "evt-repetido" });
  const enviar = () => http.manejarWebhook(new Request("http://x/api/pagos/webhook/simulada", { method: "POST", headers: { "content-type": "application/json", "x-simulada-firma": firmarEventoSimulado(cuerpo) }, body: cuerpo }), "simulada").then(async x => `${x.status} ${JSON.stringify(await x.json())}`);
  console.log("webhook 1:", await enviar(), "| webhook 2:", await enviar(), "| coche:", await regalo("coche"));
  const mal = JSON.stringify({ tipo: "pagado", pagoId: pago, monto: 1, moneda: "USD", idEvento: "x" });
  console.log("firma de otro cuerpo:", (await http.manejarWebhook(new Request("http://x/api/pagos/webhook/simulada", { method: "POST", headers: { "x-simulada-firma": firmarEventoSimulado(cuerpo) }, body: mal }), "simulada")).status);
  (process.env as Record<string, string>).NODE_ENV = "production";
  try { validarPagos(); console.log("producción + simulada: ARRANCA (MAL)"); } catch (e) { console.log("producción + simulada: falla ->", (e as Error).message); }
}
void main();
