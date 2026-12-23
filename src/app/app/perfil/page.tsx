import { Suspense } from "react";
import { Acao } from "@/components/acao";
import { Tela } from "@/components/app/tela";
import { Avatar } from "@/components/avatar";
import { Cabecalho, Carregando } from "@/components/ui";
import { AtivarPush } from "@/components/ativar-push";
import { exigirLogin } from "@/lib/auth";
import { acessoPainel } from "@/lib/painel";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { FormPerfil } from "./form";
import { Sair } from "./sair";
import { TrocarSenha } from "./senha";
import { ApagarConta } from "./apagar";

export const metadata = { title: "Perfil" };

export default function PerfilPage() {
  return <Suspense fallback={<Carregando />}><Perfil /></Suspense>;
}

async function Perfil() {
  const u = await exigirLogin();
  const [{ data: p }, { areas }, { count: apagando }] = await Promise.all([
    supabaseAdmin().from("pessoas").select("nome, email, telefone, cpf, data_nascimento, sexo, vinculos(igrejas(nome))").eq("id", u.pessoaId).single(),
    acessoPainel(u),
    supabaseAdmin().from("solicitacoes").select("id", { count: "exact", head: true }).eq("pessoa_id", u.pessoaId).eq("tipo", "exclusao").in("status", ["aberta", "em_andamento"]),
  ]);
  const igrejas = (p?.vinculos ?? []).map((v) => (v.igrejas as unknown as { nome: string })?.nome).filter(Boolean);
  return (
    <Tela area="pessoas">
      <Cabecalho titulo="Perfil" arte="perfil" voltar="/app/mais">
        {areas.size > 0 && <Acao href="/painel" icone="painel" rotulo="Abrir o painel" tom="faixa" />}
      </Cabecalho>
      <div className="flex items-center gap-4">
        <Avatar nome={p?.nome ?? "?"} grande />
        <div className="min-w-0"><p className="text-xl font-bold">{p?.nome}</p><p className="truncate text-suave">{[p?.email, igrejas.join(", ")].filter(Boolean).join(" · ")}</p></div>
      </div>
      <AtivarPush completo />
      {p && <FormPerfil p={p} />}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <TrocarSenha />
        <span className="flex gap-2"><ApagarConta pedido={!!apagando} /><Sair /></span>
      </div>
    </Tela>
  );
}
