import "server-only";
import type { Usuario } from "@/lib/auth";
import { estruturasDe } from "@/lib/celulas/acesso";
import { igrejasCom } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Compra = { pessoa_id: string; nome: string; telefone: string | null; celula_id: string | null; celula: string | null; situacao: "comprou" | "falta_pagar" | "nao" };

/**
 * Quem já comprou e quem não, pra quem cuida de gente. Líder e líder em treinamento veem a própria
 * célula, a supervisão vê as células dela e quem tem eventos.ver vê a igreja. Sem valores. null = não pode ver.
 */
export async function quemComprou(u: Usuario, eventoId: string) {
  const db = supabaseAdmin();
  const { data: e, error } = await db.from("eventos").select("igreja_id, alcance, status, tem_inscricao, igrejas(organizacao_id)").eq("id", eventoId).maybeSingle();
  if (error) throw error;
  if (!e?.tem_inscricao) return null;
  const { organizacao_id } = e.igrejas as unknown as { organizacao_id: string };
  // o Fire é de todas as igrejas: cada uma olha a sua gente
  const { data: igrejas, error: e1 } = e.alcance === "organizacao" ? await db.from("igrejas").select("id").eq("organizacao_id", organizacao_id) : { data: [{ id: e.igreja_id }], error: null };
  if (e1) throw e1;
  const doEvento = igrejas!.map((i) => i.id as string);
  const minhas = igrejasCom(u.permissoes, "eventos.ver").filter((id) => doEvento.includes(id));

  let celulas: string[] = [];
  if (e.status === "publicado" || e.status === "encerrado") {
    const estruturas = await estruturasDe(u.pessoaId);
    const [lidera, supervisiona] = await Promise.all([
      db.from("celula_participantes").select("celulas!inner(id, igreja_id)").eq("pessoa_id", u.pessoaId).is("ate", null).in("funcao", ["lider", "lider_treinamento"]).in("celulas.igreja_id", doEvento),
      estruturas.length ? db.from("celulas").select("id").in("estrutura_id", estruturas).eq("status", "ativa").in("igreja_id", doEvento) : { data: [], error: null },
    ]);
    const falha = lidera.error ?? supervisiona.error;
    if (falha) throw falha;
    celulas = [...new Set([...lidera.data!.map((l) => (l.celulas as unknown as { id: string }).id), ...supervisiona.data!.map((c) => c.id as string)])];
  }
  if (!minhas.length && !celulas.length) return null;

  const pessoas: Compra[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error: falhou } = await db.rpc("compras_do_evento", { p_evento: eventoId, p_igrejas: minhas, p_celulas: celulas }).range(de, de + 999);
    if (falhou) throw falhou;
    pessoas.push(...(data as Compra[]));
    if (data.length < 1000) break;
  }
  const conta = (s: Compra["situacao"]) => pessoas.filter((p) => p.situacao === s).length;
  return { comprou: conta("comprou"), faltaPagar: conta("falta_pagar"), nao: conta("nao"), pessoas };
}
