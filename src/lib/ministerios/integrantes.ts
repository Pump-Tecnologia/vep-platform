import "server-only";
import { hojeBR, inicioDoDia } from "@/lib/datas";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Papel = "lider" | "auxiliar" | "membro";
export interface Integrante {
  pessoaId: string;
  ministerioId: string;
  nome: string;
  telefone: string | null;
  papel: Papel;
  status: "em_teste" | "ativo" | "afastado" | "saiu";
  desde: string;
  observacoes: string | null;
  funcoes: { id: string; nome: string }[];
  /** Escalas no mês corrente, nos últimos 60 dias, recusas em 60 dias e convites futuros sem resposta. */
  noMes: number;
  em60: number;
  recusas: number;
  pendentes: number;
}

const ORDEM: Record<Papel, number> = { lider: 0, auxiliar: 1, membro: 2 };

/** Líderes e integrantes dos ministérios, com o quanto cada um tem servido. Quem saiu fica de fora, salvo pedido. */
export async function integrantesDe(ministerios: string[], { comSaidos = false, pessoaId }: { comSaidos?: boolean; pessoaId?: string } = {}): Promise<Integrante[]> {
  if (!ministerios.length) return [];
  const db = supabaseAdmin();
  const agora = new Date().toISOString();
  const mes = hojeBR().slice(0, 7);
  const desde60 = new Date(Date.now() - 60 * 864e5).toISOString();
  const inicio = [desde60, new Date(inicioDoDia(`${mes}-01`)).toISOString()].sort()[0];
  let qm = db.from("ministerio_membros").select("ministerio_id, pessoa_id, funcao, status, desde, observacoes, pessoas(nome, telefone)").in("ministerio_id", ministerios).limit(5000);
  let qf = db.from("membro_funcoes").select("ministerio_id, pessoa_id, ministerio_funcoes!inner(id, nome, ordem, ativa)").in("ministerio_id", ministerios).eq("ministerio_funcoes.ativa", true).limit(10000);
  let qe = db.from("escalas").select("pessoa_id, status, compromissos!inner(ministerio_id, inicio, cancelado, escala_status)").in("compromissos.ministerio_id", ministerios)
    .eq("compromissos.cancelado", false).eq("compromissos.escala_status", "publicada").gte("compromissos.inicio", inicio).limit(10000);
  if (!comSaidos) qm = qm.neq("status", "saiu");
  if (pessoaId) { qm = qm.eq("pessoa_id", pessoaId); qf = qf.eq("pessoa_id", pessoaId); qe = qe.eq("pessoa_id", pessoaId); }
  const [{ data: membros }, { data: funcoes }, { data: escalas }] = await Promise.all([qm, qf, qe]);

  const chave = (m: string, p: string) => `${m}:${p}`;
  const fs = new Map<string, { id: string; nome: string; ordem: number }[]>();
  for (const f of funcoes ?? []) {
    const k = chave(f.ministerio_id, f.pessoa_id);
    fs.set(k, [...(fs.get(k) ?? []), f.ministerio_funcoes as unknown as { id: string; nome: string; ordem: number }]);
  }
  const uso = new Map<string, { noMes: number; em60: number; recusas: number; pendentes: number }>();
  for (const e of escalas ?? []) {
    const c = e.compromissos as unknown as { ministerio_id: string; inicio: string };
    const k = chave(c.ministerio_id, e.pessoa_id);
    const n = uso.get(k) ?? { noMes: 0, em60: 0, recusas: 0, pendentes: 0 };
    const quando = new Date(c.inicio).toISOString();
    if (e.status === "recusado") { if (quando >= desde60) n.recusas++; }
    else {
      if (new Date(quando).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).startsWith(mes)) n.noMes++;
      if (quando >= desde60 && quando <= agora) n.em60++;
      if (e.status === "pendente" && quando > agora) n.pendentes++;
    }
    uso.set(k, n);
  }
  return (membros ?? [])
    .map((m): Integrante => {
      const p = m.pessoas as unknown as { nome: string; telefone: string | null };
      const k = chave(m.ministerio_id, m.pessoa_id);
      return {
        pessoaId: m.pessoa_id, ministerioId: m.ministerio_id, nome: p.nome, telefone: p.telefone, papel: m.funcao, status: m.status, desde: m.desde, observacoes: m.observacoes,
        funcoes: (fs.get(k) ?? []).sort((a, b) => a.ordem - b.ordem).map(({ id, nome }) => ({ id, nome })),
        ...(uso.get(k) ?? { noMes: 0, em60: 0, recusas: 0, pendentes: 0 }),
      };
    })
    .sort((a, b) => Number(a.status === "saiu") - Number(b.status === "saiu") || ORDEM[a.papel] - ORDEM[b.papel] || a.nome.localeCompare(b.nome));
}
