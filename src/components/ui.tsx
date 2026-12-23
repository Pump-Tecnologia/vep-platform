import type { AreaId } from "@/lib/permissoes";
import { corEvento } from "@/lib/evento-visual";
import { Abas, type Aba } from "./abas";
import { Acao } from "./acao";
import { Icone, type NomeIcone } from "./icone";

/**
 * Peças visuais do painel e do app. Regras: nada separado por linha nem borda (só espaço
 * e tom), sem texto explicando a tela, ação é ícone (acao.tsx). Cores e fonte: tema.css.
 */

export const campo = "campo";

/** Cor de cada frente. "igreja" é o geral. */
export type EspacoId = AreaId | "igreja";
export const ICONE_ESPACO: Record<EspacoId, NomeIcone> = {
  igreja: "igreja", pessoas: "pessoas", celulas: "celulas", escola: "escola", ministerios: "ministerios", eventos: "eventos", loja: "loja", financeiro: "financeiro", config: "config",
};

/** Pinta tudo que está dentro com a cor da frente. */
export function Espaco({ area, cor, estreito, children }: { area: EspacoId | "evento"; /** Só evento tem cor própria. */ cor?: string | null; estreito?: boolean; children: React.ReactNode }) {
  return <main className={`espaco ${estreito ? "espaco-estreito" : ""}`} data-espaco={area} style={corEvento(cor)}>{children}</main>;
}

/** Topo da tela. No app é uma faixa de cor; no painel é neutro, com as abas em cima. Dentro de .miolo (tela que já tem faixa) vira só o título. children = ações. */
export function Faixa({ titulo, sobre, voltar, arte, abas, children }: { titulo: string; sobre?: React.ReactNode; voltar?: string; arte?: NomeIcone; abas?: Aba[]; children?: React.ReactNode }) {
  return (
    <header className={`faixa ${abas ? "faixa-com-abas" : ""}`}>
      {arte && <Icone nome={arte} cheio className="faixa-arte" />}
      <div className="faixa-topo">
        {voltar && <Acao href={voltar} icone="voltar" rotulo="Voltar" tom="faixa" />}
        <div className="min-w-0 flex-1">
          <h1>{titulo}</h1>
          {sobre && <p className="faixa-sobre">{sobre}</p>}
        </div>
        {children && <div className="faixa-acoes">{children}</div>}
      </div>
      {abas && <Abas abas={abas} />}
    </header>
  );
}

/** Mesma peça com o nome antigo: título da tela. */
export const Cabecalho = Faixa;

/** Lugar da faixa enquanto carrega, pra tela não pular. */
export const FaixaVazia = () => <div className="faixa" aria-hidden><div className="faixa-topo"><div className="h-9" /></div></div>;

export function Cartao({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`superficie rounded-xl p-5 ${className}`}>{children}</section>;
}

/** Fileira de números soltos, sem caixa. */
export const Numeros = ({ children }: { children: React.ReactNode }) => <section className="numeros">{children}</section>;

export function Numero({ rotulo, valor, alerta, href }: { rotulo: string; valor: string | number; alerta?: boolean; href?: string }) {
  const corpo = <><strong>{valor}</strong><span>{rotulo}</span></>;
  const classe = `numero ${alerta ? "numero-alerta" : ""}`;
  return href ? <a href={href} className={classe}>{corpo}</a> : <div className={classe}>{corpo}</div>;
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="py-10 text-center text-suave">{children}</p>;
}

export const Carregando = () => <div className="carregando" role="status" aria-label="Carregando"><i /><i /><i /></div>;

/** Tabela do painel: rola de lado no celular em vez de espremer. Coluna "" não mostra título. */
export function Tabela({ colunas, children }: { colunas: string[]; children: React.ReactNode }) {
  return (
    <div className="tabela superficie">
      <table>
        <thead><tr>{colunas.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const TONS: Record<string, string> = {
  pago: "ok", confirmada: "ok", confirmado: "ok", publicado: "ok", publicada: "ok", aprovado: "ok", aprovada: "ok", ativo: "ok", ativa: "ok",
  pendente: "atencao", enviado: "atencao", em_teste: "atencao", expirado: "neutro", reembolsado: "neutro", recusado: "erro",
};
/** Situação de alguma coisa, com a cor certa. */
export function Situacao({ s, children }: { s: string; children?: React.ReactNode }) {
  return <span className={`selo selo-${TONS[s] ?? "neutro"}`}>{children ?? s}</span>;
}
