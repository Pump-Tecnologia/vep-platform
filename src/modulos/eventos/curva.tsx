import { dataBR } from "@/lib/format";

/** Confirmados acumulados, do primeiro até hoje. */
export function Curva({ datas }: { datas: string[] }) {
  const t = datas.map((d) => Date.parse(d)).sort((a, b) => a - b);
  if (t.length < 3) return null;
  const agora = new Date().getTime(), inicio = t[0], PONTOS = 24;
  const y = (i: number) => {
    const ate = inicio + ((agora - inicio) * i) / PONTOS;
    return Math.round((84 - (t.filter((x) => x <= ate).length / t.length) * 76) * 10) / 10;
  };
  const linha = Array.from({ length: PONTOS + 1 }, (_, i) => `${i ? "L" : "M"}${Math.round((i * 2620) / PONTOS) / 10} ${y(i)}`).join("");
  return (
    <div className="mt-2" aria-hidden>
      <svg viewBox="0 0 270 92" className="block w-full max-w-md overflow-visible">
        <path d={`${linha}L262 92L0 92Z`} fill="#ececea" />
        <path d={linha} fill="none" stroke="#141414" strokeWidth={1.8} strokeLinejoin="round" />
        <circle cx={262} cy={y(PONTOS)} r={5} fill="var(--destaque)" stroke="#f7f7f5" strokeWidth={2.5} />
      </svg>
      <p className="mt-2 flex max-w-md justify-between text-sm text-suave"><span>{dataBR(datas.reduce((a, b) => (a < b ? a : b)))}</span><span>Hoje</span></p>
    </div>
  );
}
