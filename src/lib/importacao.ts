import "server-only";
import { z } from "zod";
import { refIdade } from "@/lib/datas";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cpfValido } from "@/lib/inscricao";

/**
 * Importa vendas feitas fora do sistema (planilha). As colunas já chegam
 * mapeadas pelo navegador; aqui normalizamos, validamos e gravamos.
 */

const txt = z.string().trim().max(300).nullish().transform((v) => (v ? v : null));

export const linhaSchema = z.object({
  nome: z.string().trim().min(2),
  cpf: txt,
  telefone: txt,
  data_nascimento: txt,
  sexo: txt,
  tipo: txt,
  lote: txt,
  onibus: txt,
  valor_pago: txt,
  forma: txt,
  responsavel_nome: txt,
  responsavel_telefone: txt,
  observacao: txt,
});

export const importacaoSchema = z.object({
  linhas: z.array(linhaSchema).min(1).max(5000),
  simular: z.boolean().default(true),
});

export type Linha = z.infer<typeof linhaSchema>;

export interface ResultadoLinha {
  linha: number; // 1 = primeira linha de dados
  nome: string;
  status: "ok" | "duplicado" | "erro";
  pago: boolean;
  valor_centavos: number;
  tipo?: string;
  avisos: string[];
  erro?: string;
}

const soDigitos = (s: string) => s.replace(/\D/g, "");
const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Aceita 31/12/2010, 31-12-2010, 2010-12-31 e número serial do Excel. */
export function parseData(v: string | null): string | null {
  if (!v) return null;
  const s = v.trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) {
    let ano = Number(m[3]);
    if (ano < 100) ano += ano > 30 ? 1900 : 2000;
    return iso(ano, Number(m[2]), Number(m[1]));
  }
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3]));
  if (/^\d{4,5}(\.\d+)?$/.test(s)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 864e5);
    return d.toISOString().slice(0, 10);
  }
  return null;
}

function iso(a: number, m: number, d: number) {
  if (m < 1 || m > 12 || d < 1 || d > 31 || a < 1900 || a > 2100) return null;
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return dt.toISOString().slice(0, 10);
}

/** "R$ 1.234,56" | "1234.56" | "350" -> centavos */
export function parseValor(v: string | null): number | null {
  if (!v) return null;
  let s = v.replace(/[R$\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

function parseSexo(v: string | null): "M" | "F" | null {
  if (!v) return null;
  const s = norm(v);
  if (["m", "masc", "masculino", "homem", "h"].includes(s)) return "M";
  if (["f", "fem", "feminino", "mulher"].includes(s)) return "F";
  return null;
}

function parseForma(v: string | null): "PIX" | "DINHEIRO" | "MAQUININHA" {
  const s = norm(v ?? "");
  if (s.includes("pix")) return "PIX";
  if (s.includes("cart") || s.includes("maq") || s.includes("credito") || s.includes("debito")) return "MAQUININHA";
  return "DINHEIRO";
}

function idadeEm(nasc: string, ref: Date) {
  const n = new Date(nasc + "T12:00:00Z");
  let i = ref.getUTCFullYear() - n.getUTCFullYear();
  const m = ref.getUTCMonth() - n.getUTCMonth();
  if (m < 0 || (m === 0 && ref.getUTCDate() < n.getUTCDate())) i--;
  return i;
}

export async function importarVendas(
  eventoId: string,
  linhas: Linha[],
  opts: { simular: boolean; usuarioId: string },
) {
  const db = supabaseAdmin();
  const { data: evento } = await db.from("eventos").select("*").eq("id", eventoId).single();
  if (!evento) throw new Error("Evento não encontrado");

  const [{ data: tipos }, { data: lotes }, { data: onibus }, { data: precos }] = await Promise.all([
    db.from("tipos_ingresso").select("*").eq("evento_id", eventoId).order("ordem"),
    db.from("lotes").select("*").eq("evento_id", eventoId).order("ordem"),
    db.from("onibus").select("*").eq("evento_id", eventoId),
    db.from("precos").select("*, lotes!inner(evento_id)").eq("lotes.evento_id", eventoId),
  ]);
  const inicio = refIdade(evento.inicio);
  const vistos = new Set<string>();
  const { data: loteAtual } = await db.rpc("lote_vigente", { p_evento: eventoId }).maybeSingle<{ id: string | null }>();

  // Nomes já inscritos (para quem veio sem CPF/telefone na planilha)
  const { data: jaInscritos } = await db
    .from("inscricoes")
    .select("pessoas(nome, telefone)")
    .eq("evento_id", eventoId)
    .neq("status", "cancelada");
  const nomesInscritos = new Set(
    (jaInscritos ?? []).map((i) => norm((i.pessoas as unknown as { nome: string }).nome)),
  );
  const resultados: ResultadoLinha[] = [];

  for (const [idx, l] of linhas.entries()) {
    const r: ResultadoLinha = { linha: idx + 1, nome: l.nome, status: "ok", pago: false, valor_centavos: 0, avisos: [] };
    resultados.push(r);
    try {
      const cpf = l.cpf ? soDigitos(l.cpf) : null;
      if (cpf && !cpfValido(cpf)) r.avisos.push("CPF inválido, importado sem CPF");
      const cpfOk = cpf && cpfValido(cpf) ? cpf : null;
      const tel = l.telefone ? soDigitos(l.telefone) : null;
      const telOk = tel && tel.length >= 10 && tel.length <= 13 ? tel : null;
      const nasc = parseData(l.data_nascimento);
      if (l.data_nascimento && !nasc) r.avisos.push(`Data "${l.data_nascimento}" não reconhecida`);
      const sexo = parseSexo(l.sexo);

      // Duplicado dentro da própria planilha
      const chave = cpfOk ?? `${norm(l.nome)}|${telOk ?? ""}`;
      if (vistos.has(chave)) {
        r.status = "duplicado";
        r.erro = "Repetido na planilha";
        continue;
      }
      vistos.add(chave);

      // Tipo: pelo nome da coluna, senão pela idade, senão o primeiro (adulto)
      const idade = nasc ? idadeEm(nasc, inicio) : null;
      let tipo = l.tipo ? tipos?.find((t) => norm(t.nome) === norm(l.tipo!)) : undefined;
      if (!tipo && idade != null)
        tipo = tipos?.find((t) => (t.idade_min == null || idade >= t.idade_min) && (t.idade_max == null || idade <= t.idade_max));
      if (!tipo) {
        tipo = tipos?.[0];
        if (l.tipo) r.avisos.push(`Tipo "${l.tipo}" não existe, usado "${tipo?.nome}"`);
      }
      if (!tipo) throw new Error("Evento sem tipos de ingresso cadastrados");
      r.tipo = tipo.nome;

      const lote = l.lote ? lotes?.find((x) => norm(x.nome) === norm(l.lote!) || String(x.ordem) === soDigitos(l.lote!)) : undefined;
      if (l.lote && !lote) r.avisos.push(`Lote "${l.lote}" não encontrado`);
      const bus = l.onibus ? onibus?.find((o) => norm(o.nome) === norm(l.onibus!) || norm(o.cidade_saida) === norm(l.onibus!)) : undefined;
      if (l.onibus && !bus) r.avisos.push(`Ônibus "${l.onibus}" não encontrado`);

      // Valor: o que a planilha diz que foi pago; senão o preço do lote informado; senão o do lote atual
      const pago = parseValor(l.valor_pago);
      const loteRef = lote?.id ?? loteAtual?.id ?? null;
      const preco = loteRef ? precos?.find((p) => p.lote_id === loteRef && p.tipo_ingresso_id === tipo!.id)?.valor_centavos : undefined;
      const valor = pago ?? preco ?? 0;
      r.valor_centavos = valor;
      r.pago = pago != null; // valor 0 explícito = isento
      if (pago == null) r.avisos.push("Sem valor pago: entra como pendente");

      const menor = idade != null && idade < evento.idade_maioridade;
      if (menor && evento.exige_autorizacao_menor) r.avisos.push("Menor: autorização a coletar no check-in");

      // Pessoa existente?
      let pessoaId: string | null = null;
      if (cpfOk) {
        const { data } = await db.from("pessoas").select("id").eq("cpf", cpfOk).maybeSingle();
        pessoaId = data?.id ?? null;
      }
      if (!pessoaId && telOk) {
        const { data } = await db.from("pessoas").select("id, nome").eq("telefone", telOk);
        pessoaId = data?.find((p) => norm(p.nome) === norm(l.nome))?.id ?? null;
      }
      if (!pessoaId && !cpfOk && !telOk && nomesInscritos.has(norm(l.nome))) {
        r.status = "duplicado";
        r.erro = "Já existe inscrito com esse nome (sem CPF/telefone para diferenciar)";
        continue;
      }
      if (pessoaId) {
        const { count } = await db
          .from("inscricoes")
          .select("id", { count: "exact", head: true })
          .eq("evento_id", eventoId)
          .eq("pessoa_id", pessoaId)
          .neq("status", "cancelada");
        if (count) {
          r.status = "duplicado";
          r.erro = "Já inscrito no evento";
          continue;
        }
      }

      if (opts.simular) continue;

      if (!pessoaId) {
        const { data, error } = await db
          .from("pessoas")
          .insert({ nome: l.nome, cpf: cpfOk, telefone: telOk, data_nascimento: nasc, sexo })
          .select("id")
          .single();
        if (error) throw error;
        pessoaId = data.id;
      }
      await db.from("vinculos").upsert(
        { pessoa_id: pessoaId, igreja_id: evento.igreja_id },
        { onConflict: "pessoa_id,igreja_id", ignoreDuplicates: true },
      );

      const obs = [l.observacao, l.responsavel_nome && `Responsável: ${l.responsavel_nome} ${l.responsavel_telefone ?? ""}`]
        .filter(Boolean)
        .join(" | ");
      const { data: pedido, error: ePed } = await db
        .from("pedidos")
        .insert({
          igreja_id: evento.igreja_id,
          comprador_id: pessoaId,
          origem: "importacao",
          valor_centavos: valor,
          vendedor_id: opts.usuarioId,
          observacao: obs || null,
        })
        .select("id")
        .single();
      if (ePed) throw ePed;

      const { error: eIns } = await db.from("inscricoes").insert({
        evento_id: eventoId,
        pedido_id: pedido.id,
        pessoa_id: pessoaId,
        lote_id: lote?.id ?? null,
        tipo_ingresso_id: tipo.id,
        valor_centavos: valor,
        onibus_id: bus?.id ?? null,
      });
      if (eIns) throw eIns;

      if (r.pago) {
        const { data: pg, error: ePg } = await db
          .from("pagamentos")
          .insert({
            pedido_id: pedido.id,
            gateway: "manual",
            forma: valor === 0 ? "ISENTO" : parseForma(l.forma),
            valor_centavos: valor,
            recebido_por: opts.usuarioId,
          })
          .select("id")
          .single();
        if (ePg) throw ePg;
        const { error } = await db.rpc("confirmar_pagamento", {
          p_pagamento: pg.id,
          p_status: "recebido",
          p_valor_liquido: valor,
          p_pago_em: new Date().toISOString(),
        });
        if (error) throw error;
      }
    } catch (err) {
      r.status = "erro";
      r.erro = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    simulado: opts.simular,
    total: resultados.length,
    ok: resultados.filter((r) => r.status === "ok").length,
    pagos: resultados.filter((r) => r.status === "ok" && r.pago).length,
    duplicados: resultados.filter((r) => r.status === "duplicado").length,
    erros: resultados.filter((r) => r.status === "erro").length,
    linhas: resultados,
  };
}
