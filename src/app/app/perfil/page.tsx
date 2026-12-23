import { Suspense } from "react";
import Link from "next/link";
import { Cabecalho, Carregando, Cartao, botaoSec } from "@/components/ui";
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
      <Cabecalho titulo="Perfil" />
      <Cartao>
        <p className="font-medium">{p?.nome}</p>
        <p className="text-sm text-slate-600">{[p?.email, p?.telefone].filter(Boolean).join(" · ")}</p>
        <p className="text-sm text-slate-500">{igrejas.join(", ")}</p>
      </Cartao>
      <Link href="/app/ingressos" className={`${botaoSec} text-center`}>Meus ingressos</Link>
      {areas.size > 0 && <Link href="/painel" className={`${botaoSec} text-center`}>Abrir o painel de gestão</Link>}
      <TrocarSenha />
      <Sair />
    </>
  );
}
