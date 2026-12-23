import type { NomeIcone } from "@/components/icone";

export const TIPO_PEDIDO: Record<string, { nome: string; icone: NomeIcone }> = {
  oracao: { nome: "Oração", icone: "oracao" },
  conversa: { nome: "Conversa", icone: "conversa" },
  batismo: { nome: "Batismo", icone: "batismo" },
  visita: { nome: "Visita", icone: "visita" },
  servir: { nome: "Quer servir", icone: "servir" },
  conta: { nome: "Conta nova", icone: "conferir" },
  exclusao: { nome: "Apagar dados", icone: "remover" },
};
export const STATUS_PEDIDO: Record<string, string> = { aberta: "Enviado", em_andamento: "Em atendimento", concluida: "Atendido", recusada: "Encerrado", cancelada: "Retirado" };
