"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pessoaAtualId } from "@/lib/celulas/sessao";
import { escopoNaCelula } from "@/lib/celulas/acesso";

const Relatorio = z.object({
  encontroId: z.guid(),
  presentes: z.array(z.guid()).max(200),
  visitantes: z
    .array(z.object({ nome: z.string().trim().min(2).max(120), telefone: z.string().trim().max(20).optional() }))
    .max(50),
  decisoes: z.number().int().min(0).max(200),
  ofertaCentavos: z.number().int().min(0).max(100_000_00).nullable(),
  observacoes: z.string().trim().max(2000).nullable(),
});

export type ResultadoRelatorio = { ok: true } | { ok: false; erro: string };

async function encontroAutorizado(encontroId: string) {
  const pessoaId = await pessoaAtualId();
  if (!pessoaId) return { erro: "Faça login de novo." } as const;
  const { data: enc } = await supabaseAdmin().from("encontros").select("id, celula_id").eq("id", encontroId).maybeSingle();
  if (!enc) return { erro: "Encontro não encontrado." } as const;
  if (!(await escopoNaCelula(pessoaId, enc.celula_id))) return { erro: "Sem permissão nesta célula." } as const;
  return { pessoaId, celulaId: enc.celula_id } as const;
}

export async function enviarRelatorio(dados: z.input<typeof Relatorio>): Promise<ResultadoRelatorio> {
  const r = Relatorio.safeParse(dados);
  if (!r.success) return { ok: false, erro: "Confere os campos: " + r.error.issues[0]?.message };
  const acesso = await encontroAutorizado(r.data.encontroId);
  if ("erro" in acesso) return { ok: false, erro: acesso.erro! };

  const { error } = await supabaseAdmin().rpc("enviar_relatorio", {
    p_encontro: r.data.encontroId,
    p_presentes: r.data.presentes,
    p_visitantes: r.data.visitantes,
    p_decisoes: r.data.decisoes,
    p_oferta_centavos: r.data.ofertaCentavos,
    p_observacoes: r.data.observacoes,
    p_autor: acesso.pessoaId,
  });
  if (error) return { ok: false, erro: error.message };
  redirect(`/celulas/${acesso.celulaId}?relatorio=ok`);
}

export async function cancelarEncontro(formData: FormData) {
  const id = z.guid().parse(formData.get("encontroId"));
  const motivo = String(formData.get("motivo") ?? "").slice(0, 300) || null;
  const acesso = await encontroAutorizado(id);
  if ("erro" in acesso) throw new Error(acesso.erro);
  await supabaseAdmin()
    .from("encontros")
    .update({ status: "cancelado", motivo_cancelamento: motivo })
    .eq("id", id)
    .eq("status", "previsto");
  refresh();
}

export async function confirmarAnfitriao(formData: FormData) {
  const id = z.guid().parse(formData.get("encontroId"));
  const acesso = await encontroAutorizado(id);
  if ("erro" in acesso) throw new Error(acesso.erro);
  await supabaseAdmin().from("encontros").update({ anfitriao_confirmado: true }).eq("id", id);
  refresh();
}

export async function registrarContato(formData: FormData) {
  const id = z.guid().parse(formData.get("acompanhamentoId"));
  const concluir = formData.get("concluir") === "1";
  const pessoaId = await pessoaAtualId();
  if (!pessoaId) throw new Error("Faça login de novo.");
  const db = supabaseAdmin();
  const { data: a } = await db.from("acompanhamentos").select("responsavel_id, celula_id").eq("id", id).maybeSingle();
  if (!a) throw new Error("Não encontrado");
  const pode = a.responsavel_id === pessoaId || (a.celula_id && (await escopoNaCelula(pessoaId, a.celula_id)));
  if (!pode) throw new Error("Sem permissão");
  await db
    .from("acompanhamentos")
    .update({ ultimo_contato: new Date().toISOString(), status: concluir ? "concluido" : "em_andamento" })
    .eq("id", id);
  refresh();
}
