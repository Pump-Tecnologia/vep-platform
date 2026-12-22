import "server-only";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CATEGORIAS, type Categoria, type ProdutoCatalogo } from "@/lib/loja/tipos";

export * from "@/lib/loja/tipos";

const COLUNAS =
  "id, nome, descricao, foto_url, categoria, ativo, ordem, evento_id, variacoes(id, nome, valor_centavos, estoque, ativo, ordem, sku)";

function ordenar(produtos: ProdutoCatalogo[]) {
  for (const p of produtos) p.variacoes.sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));
  return produtos.sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));
}

/** Catálogo público: só ativos. */
export async function catalogoPublico(igrejaId: string) {
  const { data, error } = await supabaseAdmin()
    .from("produtos")
    .select(COLUNAS)
    .eq("igreja_id", igrejaId)
    .eq("ativo", true);
  if (error) throw error;
  const produtos = ordenar((data ?? []) as unknown as ProdutoCatalogo[]);
  for (const p of produtos) p.variacoes = p.variacoes.filter((v) => v.ativo);
  return produtos.filter((p) => p.variacoes.length > 0);
}

/** Catálogo da equipe: tudo, inclusive inativos. */
export async function catalogoEquipe(igrejaId: string) {
  const { data, error } = await supabaseAdmin().from("produtos").select(COLUNAS).eq("igreja_id", igrejaId);
  if (error) throw error;
  return ordenar((data ?? []) as unknown as ProdutoCatalogo[]);
}

/** Venda online (catálogo + checkout no app) ligada para a igreja? Padrão: desligada, só PDV. */
export async function vendaOnlineAtiva(igrejaId: string) {
  const { data } = await supabaseAdmin().from("lojas").select("venda_online").eq("igreja_id", igrejaId).maybeSingle();
  return !!data?.venda_online;
}

export async function igrejaPorSlug(slug: string) {
  const { data } = await supabaseAdmin()
    .from("igrejas")
    .select("id, nome, slug, organizacoes(nome, logo_url, cor_primaria)")
    .eq("slug", slug)
    .eq("ativa", true)
    .maybeSingle();
  if (!data) return null;
  const org = data.organizacoes as unknown as { nome: string; logo_url: string | null; cor_primaria: string | null } | null;
  return { id: data.id as string, nome: data.nome as string, slug: data.slug as string, org };
}

export async function igrejaPorId(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await supabaseAdmin().from("igrejas").select("id, nome, slug").eq("id", id).maybeSingle();
  return data as { id: string; nome: string; slug: string } | null;
}

// ---------------------------------------------------------------------
// Cadastro de produto (equipe)
// ---------------------------------------------------------------------
export const produtoSchema = z.object({
  nome: z.string().trim().min(2).max(120),
  descricao: z.string().trim().max(1000).nullish(),
  foto_url: z.url().nullish().or(z.literal("").transform(() => null)),
  categoria: z.enum(Object.keys(CATEGORIAS) as [Categoria, ...Categoria[]]),
  ativo: z.boolean().default(true),
  ordem: z.number().int().min(0).max(999).default(0),
  evento_id: z.guid().nullish(),
  variacoes: z
    .array(
      z.object({
        id: z.guid().nullish(), // sem id = nova
        nome: z.string().trim().min(1).max(60),
        sku: z.string().trim().max(40).nullish(),
        valor_centavos: z.number().int().min(0).max(10_000_00),
        estoque: z.number().int().min(0).max(100_000),
        ativo: z.boolean().default(true),
      }),
    )
    .min(1)
    .max(40),
});
export type ProdutoInput = z.infer<typeof produtoSchema>;

/** Cria ou atualiza produto + variações. Variação removida da lista vira inativa (tem histórico de venda). */
export async function salvarProduto(igrejaId: string, input: ProdutoInput, produtoId?: string) {
  const db = supabaseAdmin();
  const dados = {
    igreja_id: igrejaId,
    nome: input.nome,
    descricao: input.descricao ?? null,
    foto_url: input.foto_url ?? null,
    categoria: input.categoria,
    ativo: input.ativo,
    ordem: input.ordem,
    evento_id: input.evento_id ?? null,
  };

  let id = produtoId;
  if (id) {
    const { data, error } = await db.from("produtos").update(dados).eq("id", id).eq("igreja_id", igrejaId).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return null;
  } else {
    const { data, error } = await db.from("produtos").insert(dados).select("id").single();
    if (error) throw error;
    id = data.id as string;
  }

  const { data: atuais } = await db.from("variacoes").select("id").eq("produto_id", id);
  const idsAtuais = new Set((atuais ?? []).map((v) => v.id as string));
  const mantidas = new Set<string>();

  for (const [ordem, v] of input.variacoes.entries()) {
    const linha = {
      produto_id: id,
      nome: v.nome,
      sku: v.sku ?? null,
      valor_centavos: v.valor_centavos,
      estoque: v.estoque,
      ativo: v.ativo,
      ordem,
    };
    if (v.id && idsAtuais.has(v.id)) {
      mantidas.add(v.id);
      const { error } = await db.from("variacoes").update(linha).eq("id", v.id);
      if (error) throw error;
    } else {
      const { error } = await db.from("variacoes").insert(linha);
      if (error) throw error;
    }
  }
  const removidas = [...idsAtuais].filter((v) => !mantidas.has(v));
  if (removidas.length) await db.from("variacoes").update({ ativo: false }).in("id", removidas);
  return id;
}
