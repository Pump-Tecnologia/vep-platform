import "server-only";
import QRCode from "qrcode";
import type { Ingresso } from "@/lib/app/eventos";

export interface Bilhete { id: string; nome: string; sobre: string; qr: string; entrou: boolean; /** Ainda não pago: o cartão leva pro pagamento. */ pagar?: string }

/** QR de cada ingresso confirmado, na mesma ordem. */
export const qrDosIngressos = (confirmados: Ingresso[]) =>
  Promise.all(confirmados.map((i) => QRCode.toString(i.codigo, { type: "svg", margin: 0, errorCorrectionLevel: "M" })));

/** Um cartão por pessoa, todos no mesmo formato. Quem falta pagar vem depois. `qrs` segue a ordem dos confirmados. */
export function bilhetes(ingressos: Ingresso[], qrs: string[]): Bilhete[] {
  const cartao = (i: Ingresso) => ({ id: i.id, nome: i.nome, sobre: [i.alojamento && (i.alojamento === "barraca" ? "Barraca" : "Quarto"), i.lote ?? i.tipo].filter(Boolean).join(", "), entrou: i.entrou });
  return [
    ...ingressos.filter((i) => i.status === "confirmada").map((i, k) => ({ ...cartao(i), qr: qrs[k] })),
    ...ingressos.filter((i) => i.status === "pendente").map((i) => ({ ...cartao(i), sobre: "Falta pagar", qr: "", pagar: `/pedido/${i.pedido_id}?app=1` })),
  ];
}
