import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirEquipePagina, igrejasDaEquipe, temPapel } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { EventoEditor, type ConfigTela } from "../evento-editor";

export const metadata = { title: "Novo evento" };

export default function NovoEventoPage() {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Novo />
    </Suspense>
  );
}

async function Novo() {
  const u = await exigirEquipePagina();
  const ids = igrejasDaEquipe(u).filter((id) => temPapel(u, id, ["secretaria"]));
  if (!ids.length) notFound();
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
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div>
        <Link href="/admin" className="text-sm text-slate-500">
          ← Eventos
        </Link>
        <h1 className="text-2xl font-semibold">Novo evento</h1>
      </div>
      <EventoEditor inicial={inicial} igrejas={igrejas ?? []} />
    </div>
  );
}
