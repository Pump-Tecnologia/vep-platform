import { Suspense } from "react";
import { Cabecalho, Espaco, FaixaVazia } from "@/components/ui";
import { exigirPermissao } from "@/lib/auth";
import { igrejasCom } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { EventoEditor, type ConfigTela } from "../evento-editor";

export const metadata = { title: "Novo evento" };

export default function NovoEventoPage() {
  return (
    <Espaco area="eventos">
      <Suspense fallback={<FaixaVazia />}><Novo /></Suspense>
    </Espaco>
  );
}

async function Novo() {
  const u = await exigirPermissao("eventos.editar");
  const ids = igrejasCom(u.permissoes, "eventos.editar");
  const { data: igrejas } = await supabaseAdmin().from("igrejas").select("id, nome").in("id", ids).order("nome");

  const inicial: ConfigTela = {
    evento: {
      igreja_id: igrejas![0].id,
      nome: "",
      slug: "",
      descricao: null,
      local: null,
      inicio: "",
      fim: "",
      status: "rascunho",
      max_parcelas: 1,
      idade_maioridade: 18,
      exige_autorizacao_menor: true,
      tem_onibus: false,
      tem_hospedagem: false,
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
      <div className="miolo"><EventoEditor inicial={inicial} igrejas={igrejas ?? []} /></div>
    </>
  );
}
