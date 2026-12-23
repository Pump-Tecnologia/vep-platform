import { Acao } from "@/components/acao";
import { Suspense } from "react";
import { Cabecalho, Carregando, Cartao } from "@/components/ui";
import { exigirLogin } from "@/lib/auth";
import { acessoPainel } from "@/lib/painel";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Sair } from "./sair";
import { TrocarSenha } from "./senha";

export const metadata = { title: "Perfil" };

export default function PerfilPage() {
  return <Suspense fallback={<Carregando />}><Perfil /></Suspense>;
}

async function Perfil() {
  const u = await exigirLogin();
  const [{ data: p }, { areas }] = await Promise.all([
    supabaseAdmin().from("pessoas").select("nome, email, telefone, vinculos(igrejas(nome))").eq("id", u.pessoaId).single(),
    acessoPainel(u),
  ]);
  const igrejas = (p?.vinculos ?? []).map((v) => (v.igrejas as unknown as { nome: string })?.nome).filter(Boolean);
  return (
    <>
      <Cabecalho titulo="Perfil" arte="perfil" />
      <Cartao>
        <p className="font-medium">{p?.nome}</p>
        <p className="text-sm text-suave">{[p?.email, p?.telefone].filter(Boolean).join(" · ")}</p>
        <p className="text-sm text-suave">{igrejas.join(", ")}</p>
      </Cartao>
      <div className="flex flex-wrap items-start gap-2">
      <Acao href="/app/ingressos" icone="ingresso" rotulo="Meus ingressos" tom="suave" />
      {areas.size > 0 && <Acao href="/painel" icone="painel" rotulo="Abrir o painel de gestão" tom="suave" />}
      <TrocarSenha />
      <Sair />
      </div>
    </>
  );
}
