import { Suspense } from "react";
import { Cabecalho, Espaco, FaixaVazia } from "@/components/ui";
import { exigirPermissao } from "@/lib/auth";
import { igrejasCom } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { diaDe } from "@/lib/datas";
import { Repetir } from "@/modulos/eventos/repetir";
import { EventoEditor, type ConfigTela } from "../evento-editor";

export const metadata = { title: "Novo evento" };

export default function NovoEventoPage({ searchParams }: PageProps<"/painel/eventos/novo">) {
  return (
    <Espaco area="eventos">
      <Suspense fallback={<FaixaVazia />}><Novo searchParams={searchParams} /></Suspense>
    </Espaco>
  );
}

async function Novo({ searchParams }: { searchParams: Promise<{ de?: string | string[] }> }) {
  const u = await exigirPermissao("eventos.editar");
  const ids = igrejasCom(u.permissoes, "eventos.editar");
  const { de } = await searchParams;
  const db = supabaseAdmin();
  const [{ data: igrejas }, { data: eventos }] = await Promise.all([
    db.from("igrejas").select("id, nome").in("id", ids).order("nome"),
    db.from("eventos").select("id, nome, inicio, cor, icone").in("igreja_id", ids).neq("status", "cancelado").not("inicio", "is", null).order("inicio", { ascending: false }).limit(30),
  ]);
  const anteriores = (eventos ?? []).map((e) => ({ id: e.id, nome: e.nome, dia: diaDe(e.inicio), ano: Number(diaDe(e.inicio).slice(0, 4)), cor: e.cor, icone: e.icone }));

  const inicial: ConfigTela = {
    evento: {
      igreja_id: igrejas![0].id,
      nome: "",
      slug: "",
      descricao: null,
      local: null,
      inicio: null,
      fim: null,
      status: "rascunho",
      max_parcelas: 1,
      idade_maioridade: 18,
      exige_autorizacao_menor: true,
      tem_onibus: false,
      tem_hospedagem: false,
      tem_inscricao: true,
      alcance: "igreja",
      cor: null,
      icone: null,
    },
    tipos: [
      { chave: "adulto", nome: "Adulto", idade_min: 12, idade_max: null },
      { chave: "crianca", nome: "Criança", idade_min: 0, idade_max: 11 },
    ],
    lotes: [],
    onibus: [],
  };

  return (
    <>
      <Cabecalho titulo="Novo evento" voltar="/painel/eventos" />
      <div className="miolo">{anteriores.length > 0 && <Repetir anteriores={anteriores} inicial={typeof de === "string" ? de : undefined} />}<h2 className="text-xl">Começar do zero</h2><EventoEditor inicial={inicial} igrejas={igrejas ?? []} /></div>
    </>
  );
}
