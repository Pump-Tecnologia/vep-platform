import type { Lote } from "@/lib/app/eventos";
import { diaDe, diaEMes } from "@/lib/app/datas";
import { brl } from "@/lib/format";

export const reais = (c: number) => (c ? brl(c).replace(/,00$/, "") : "Grátis");
/** O lote fecha à meia-noite, que já é o dia seguinte: mostra o último dia em que vale. */
export const ultimoDia = (fim: string) => diaEMes(diaDe(Date.parse(fim) - 1));

/** Lotes antes de comprar: o que já foi, o de agora e os próximos. */
export function Lotes({ lotes }: { lotes: Lote[] }) {
  if (!lotes.length) return null;
  const maior = (l: Lote) => (l.precos.length ? reais(Math.max(...l.precos.map((p) => p.valor_centavos))) : "");
  return (
    <section className="lotes-bloco" aria-label="Lotes">
      <ul className="lotes">
        {lotes.map((l) => (
          <li key={l.id} data-s={l.situacao}>
            {l.nome}<strong>{maior(l)}</strong>{l.situacao === "esgotado" ? "esgotado" : l.situacao === "encerrado" ? "encerrado" : l.situacao === "futuro" ? `em ${diaEMes(diaDe(l.inicio))}` : `até ${ultimoDia(l.fim)}`}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Preços do lote de agora quando muda por idade. Mora em Informações. */
export const precosPorIdade = (lotes: Lote[]) => {
  const agora = lotes.find((l) => l.situacao === "atual");
  return agora && new Set(agora.precos.map((p) => p.valor_centavos)).size > 1 ? agora.precos : [];
};
export const Precos = ({ precos }: { precos: Lote["precos"] }) => (
  <section className="lotes-bloco" aria-label="Valores"><ul className="precos">{precos.map((p) => <li key={p.tipo_id}><span>{p.nome}</span><b>{reais(p.valor_centavos)}</b></li>)}</ul></section>
);
