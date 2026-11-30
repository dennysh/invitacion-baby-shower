"use client";
import { useEffect, useState } from "react";
import type { Lang, Textos } from "@/lib/diccionarios";

const INTERVALO_MS = 2000, MAX_INTENTOS = 45;
type Vista = "pending" | "paid" | "failed" | "cancelled" | "timeout" | "error";

/** Sondeo con tope: el estado real lo decide el webhook; esta página solo lo consulta. */
export function EstadoPago({ id, slug, lang, t }: { id: string; slug: string; lang: Lang; t: Textos }) {
  const [vista, setVista] = useState<Vista>("pending");
  const [ronda, setRonda] = useState(0);
  useEffect(() => {
    let activo = true, intentos = 0, timer: ReturnType<typeof setTimeout> | undefined;
    async function consultar() {
      intentos++;
      let siguiente: Vista = "pending";
      try {
        const r = await fetch(`/api/pagos/${id}`, { cache: "no-store" });
        if (!r.ok) throw new Error("request_failed");
        const { estado } = await r.json();
        if (estado === "paid" || estado === "failed" || estado === "cancelled") siguiente = estado;
      } catch { siguiente = intentos >= MAX_INTENTOS ? "error" : "pending"; }
      if (!activo) return;
      if (siguiente !== "pending") { setVista(siguiente); return; }
      if (intentos >= MAX_INTENTOS) { setVista("timeout"); return; }
      timer = setTimeout(consultar, INTERVALO_MS);
    }
    void consultar();
    return () => { activo = false; clearTimeout(timer); };
  }, [id, ronda]);
  const textos: Record<Vista, string> = { pending: t.returnConfirming, paid: t.returnPaid, failed: t.returnFailed, cancelled: t.returnCancelled, timeout: t.returnTimeout, error: t.returnError };
  const reintentable = vista === "timeout" || vista === "error";
  return <section className="payment-return" aria-live="polite">
    <p role="status" className={vista === "pending" ? "payment-pending" : undefined}>{textos[vista]}</p>
    {reintentable && <button className="dialog-action" onClick={() => { setVista("pending"); setRonda(n => n + 1); }}>{t.returnRetry}</button>}
    <a className="gift-link" href={`/${lang}/${slug}/regalos`}>{t.returnGiftList}</a>
  </section>;
}
