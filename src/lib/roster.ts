import "server-only";
import { refIdade } from "@/lib/datas";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface ItemRoster {
  id: string;
  pedido_id: string;
  codigo: string;
  nome: string;
  cpf_final: string | null;
  telefone: string | null;
  tipo: string;
  status: "pendente" | "confirmada" | "cancelada";
  origem: string;
  forma: string | null;
  valor_centavos: number;
  onibus: string | null;
  quarto: string | null;
  menor: boolean;
  autorizacao: boolean;
  restricoes: string | null;
  checkin_em: string | null;
  criado_em: string;
}

function idadeEm(nasc: string, ref: Date) {
  const n = new Date(nasc + "T12:00:00Z");
  let i = ref.getUTCFullYear() - n.getUTCFullYear();
  const m = ref.getUTCMonth() - n.getUTCMonth();
  if (m < 0 || (m === 0 && ref.getUTCDate() < n.getUTCDate())) i--;
  return i;
}

/** Lista de inscrições do evento já no formato do painel e do check-in. */
export async function rosterDoEvento(eventoId: string): Promise<ItemRoster[]> {
  const db = supabaseAdmin();
  const { data: evento } = await db.from("eventos").select("inicio, idade_maioridade").eq("id", eventoId).single();
  const ref = refIdade(evento!.inicio);

  const itens: ItemRoster[] = [];
  const PAGINA = 1000;
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await db
      .from("inscricoes")
      .select(
        "id, pedido_id, codigo, status, valor_centavos, restricoes_alimentares, created_at, pessoas(nome, cpf, telefone, data_nascimento), tipos_ingresso(nome, idade_max), onibus(nome), quartos(nome), autorizacoes_menor(inscricao_id), checkins(ponto, feito_em), pedidos(origem, pagamentos(forma, status))",
      )
      .eq("evento_id", eventoId)
      .order("created_at")
      .range(de, de + PAGINA - 1);
    if (error) throw error;
    for (const r of data as unknown as Linha[]) {
      const nasc = r.pessoas.data_nascimento;
      const menor = nasc ? idadeEm(nasc, ref) < evento!.idade_maioridade : (r.tipos_ingresso.idade_max ?? 99) < evento!.idade_maioridade;
      const pago = r.pedidos.pagamentos.find((p) => p.status === "recebido" || p.status === "confirmado") ?? r.pedidos.pagamentos[0];
      itens.push({
        id: r.id,
        pedido_id: r.pedido_id,
        codigo: r.codigo,
        nome: r.pessoas.nome,
        cpf_final: r.pessoas.cpf ? r.pessoas.cpf.slice(-4) : null,
        telefone: r.pessoas.telefone,
        tipo: r.tipos_ingresso.nome,
        status: r.status,
        origem: r.pedidos.origem,
        forma: pago?.forma ?? null,
        valor_centavos: r.valor_centavos,
        onibus: r.onibus?.nome ?? null,
        quarto: r.quartos?.nome ?? null,
        menor,
        autorizacao: !!r.autorizacoes_menor,
        restricoes: r.restricoes_alimentares,
        checkin_em: r.checkins.find((c) => c.ponto === "chegada")?.feito_em ?? null,
        criado_em: r.created_at,
      });
    }
    if (data.length < PAGINA) break;
  }
  return itens;
}

interface Linha {
  id: string;
  pedido_id: string;
  codigo: string;
  status: ItemRoster["status"];
  valor_centavos: number;
  restricoes_alimentares: string | null;
  created_at: string;
  pessoas: { nome: string; cpf: string | null; telefone: string | null; data_nascimento: string | null };
  tipos_ingresso: { nome: string; idade_max: number | null };
  onibus: { nome: string } | null;
  quartos: { nome: string } | null;
  autorizacoes_menor: { inscricao_id: string } | null;
  checkins: { ponto: string; feito_em: string }[];
  pedidos: { origem: string; pagamentos: { forma: string; status: string }[] };
}
