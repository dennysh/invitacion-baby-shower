"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Lang, Textos } from "@/lib/diccionarios";

/** Botones de la pasarela de prueba: llaman al servidor, que entrega el evento firmado al webhook interno. */
export function PasarelaSimulada({ id, slug, lang, t, monto }: { id: string; slug: string; lang: Lang; t: Textos; monto: string }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(false);
  async function actuar(accion: "pagar" | "cancelar") {
    setOcupado(true); setError(false);
    try {
      const r = await fetch(`/api/pagos/simulada/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion }) });
      if (!r.ok) throw new Error("request_failed");
      router.push(`/${lang}/${slug}/pago?id=${id}`);
    } catch { setError(true); setOcupado(false); }
  }
  return <section className="payment-return">
    <p>{t.simBody}</p>
    <p>{t.simAmount}: <strong>{monto}</strong></p>
    <button className="dialog-action" disabled={ocupado} onClick={() => actuar("pagar")}>{t.simPay}</button>
    <button className="dialog-action secondary" disabled={ocupado} onClick={() => actuar("cancelar")}>{t.simCancel}</button>
    <p role="alert">{error ? t.error : ""}</p>
  </section>;
}
