import type { ReactNode } from "react";
import { Capa } from "@/components/app/capa";
import { Icone } from "@/components/icone";

export interface CelulaCapa { nome: string; versao: number | null }
export interface RedeCapa { nome: string; cor: string | null; capa_url: string | null }

/** "Continuadores" e "2.0". Célula com nome livre não tem versão. */
export const nomeEVersao = (c: CelulaCapa) => ({ nome: c.versao ? c.nome.replace(/\s+\d+\.0$/, "") : c.nome, versao: c.versao ? `${c.versao}.0` : null });

/** Capa da célula, com a cor e a imagem da rede. */
export function CapaCelula({ celula, rede, sobre, children }: { celula: CelulaCapa; rede: RedeCapa | null; sobre?: string | null; children?: ReactNode }) {
  const { nome, versao } = nomeEVersao(celula);
  return (
    <Capa cor={rede?.cor} imagem={rede?.capa_url} topo={<><div><h2>{nome}</h2>{sobre && <p>{sobre}</p>}</div>{versao && <span className="versao">{versao}</span>}</>}>
      {children}
    </Capa>
  );
}

/** Abre o endereço no mapa. */
export const NoMapa = ({ onde }: { onde: string }) => (
  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(onde)}`} target="_blank" rel="noreferrer" aria-label="Como chegar" className="redondo !h-[54px] !w-[54px]"><Icone nome="local" cheio /></a>
);
