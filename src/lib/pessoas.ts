import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Tira o que tem significado especial nos filtros do PostgREST e no LIKE. */
export const termoSeguro = (t: string) => t.replace(/[%_*,()\\"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);

/**
 * Acha UMA pessoa já cadastrada pelo que foi digitado (telefone, e-mail ou nome),
 * só entre quem tem vínculo com as igrejas dadas. Nunca cria: pra dar
 * responsabilidade ou acesso a pessoa precisa existir no cadastro.
 */
export async function pessoaDaBusca(texto: string, igrejas: string[]): Promise<{ id: string; nome: string } | { erro: string }> {
  // "Nome · telefone", como a lista de sugestões preenche
  const partes = texto.split(" · ");
  const digitos = (partes.at(-1) ?? "").replace(/\D/g, "");
  if (!igrejas.length) return { erro: "Sem permissão." };
  let q = supabaseAdmin().from("pessoas").select("id, nome, vinculos!inner(igreja_id)").in("vinculos.igreja_id", igrejas).limit(2);
  if (/^\d{10,13}$/.test(digitos)) q = q.eq("telefone", digitos);
  else if (texto.includes("@")) q = q.eq("email", texto.trim());
  else {
    const termo = termoSeguro(texto);
    if (termo.length < 3) return { erro: "Digite o nome completo ou o telefone." };
    q = q.ilike("nome", termo);
  }
  const { data } = await q;
  if (!data?.length) return { erro: "Pessoa não encontrada. Cadastre em Pessoas primeiro." };
  if (data.length > 1) return { erro: "Tem mais de uma pessoa assim. Use o telefone com DDD." };
  return { id: data[0].id, nome: data[0].nome };
}

/** Como a pessoa aparece num campo de busca: "Nome · telefone". pessoaDaBusca entende de volta. */
export const etiquetaPessoa = (p: { nome: string; telefone: string | null }) => [p.nome, p.telefone].filter(Boolean).join(" · ");
