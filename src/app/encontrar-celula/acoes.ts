"use server";

import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pessoaPorTelefone } from "@/lib/celulas/acesso";

const Interesse = z.object({
  celulaId: z.guid(),
  nome: z.string().trim().min(2, "Informe seu nome").max(120),
  telefone: z
    .string()
    .transform((t) => t.replace(/\D/g, ""))
    .refine((t) => /^\d{10,11}$/.test(t), "WhatsApp com DDD"),
});

export type Estado = { ok: boolean; erro?: string } | null;

/** Pessoa pública pede pra participar: vira acompanhamento do líder (push em até 15 min). */
export async function queroParticipar(_: Estado, fd: FormData): Promise<Estado> {
  const r = Interesse.safeParse({ celulaId: fd.get("celulaId"), nome: fd.get("nome"), telefone: fd.get("telefone") ?? "" });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const db = supabaseAdmin();
  const { data: c } = await db.from("celulas").select("id, igreja_id").eq("id", r.data.celulaId).eq("status", "ativa").maybeSingle();
  if (!c) return { ok: false, erro: "Célula não encontrada." };
  const { data: lider } = await db
    .from("celula_participantes")
    .select("pessoa_id")
    .eq("celula_id", c.id)
    .eq("funcao", "lider")
    .is("ate", null)
    .limit(1)
    .maybeSingle();
  const pessoaId = await pessoaPorTelefone(r.data.nome, r.data.telefone);
  await db.from("vinculos").upsert({ pessoa_id: pessoaId, igreja_id: c.igreja_id, status: "visitante" }, { onConflict: "pessoa_id,igreja_id", ignoreDuplicates: true });
  const { error } = await db.from("acompanhamentos").insert({
    igreja_id: c.igreja_id,
    pessoa_id: pessoaId,
    celula_id: c.id,
    responsavel_id: lider?.pessoa_id ?? null,
    motivo: "interesse",
  });
  // 23505 = já existe um pedido aberto dessa pessoa: tudo certo
  if (error && error.code !== "23505") return { ok: false, erro: "Não deu pra enviar agora. Tenta de novo." };
  return { ok: true };
}
