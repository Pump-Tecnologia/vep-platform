import type { TipoLideranca } from "@/lib/app/equipe";
import type { NomeIcone } from "@/components/icone";
import type { EspacoId } from "@/components/ui";

/** unico: só cabe uma pessoa, quem entra substitui. */
export interface Papel { id: string; nome: string; unico?: boolean }
export const PAPEIS: Record<TipoLideranca, Papel[]> = {
  ministerio: [{ id: "lider", nome: "Líder" }, { id: "auxiliar", nome: "Auxiliar" }, { id: "membro", nome: "Integrante" }],
  rede: [{ id: "responsavel", nome: "Responsável", unico: true }],
  celula: [{ id: "lider", nome: "Líder" }, { id: "lider_treinamento", nome: "Em treinamento" }, { id: "anfitriao", nome: "Anfitrião" }, { id: "membro", nome: "Membro" }],
  turma: [{ id: "professor", nome: "Professor", unico: true }, { id: "coordenador", nome: "Coordenador", unico: true }, { id: "auxiliar", nome: "Auxiliar" }],
};
export const GRUPO: Record<TipoLideranca, { nome: string; icone: NomeIcone; area: EspacoId }> = {
  ministerio: { nome: "Ministérios", icone: "ministerios", area: "ministerios" },
  rede: { nome: "Redes", icone: "redes", area: "celulas" },
  celula: { nome: "Células", icone: "celulas", area: "celulas" },
  turma: { nome: "Turmas", icone: "escola", area: "escola" },
};
