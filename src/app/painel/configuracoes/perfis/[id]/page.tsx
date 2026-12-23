import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Carregando } from "@/components/ui";
import { organizacoesQueAdministra } from "@/lib/acessos";
import { exigirPermissao } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { FormPerfil } from "../../forms";

export const metadata = { title: "Perfil de acesso" };

export default function PerfilPage({ params }: PageProps<"/painel/configuracoes/perfis/[id]">) {
  return <Suspense fallback={<Carregando />}><Perfil params={params} /></Suspense>;
}

/** /novo cria; um id edita. */
async function Perfil({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await exigirPermissao("config.acessos");
  const orgs = await organizacoesQueAdministra(u.pessoaId);
  if (!orgs.length) notFound();
  if (id === "novo") return <FormPerfil org={orgs[0]} />;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: perfil } = await supabaseAdmin().from("perfis").select("id, organizacao_id, nome, descricao, acesso_total, permissoes").eq("id", id).in("organizacao_id", orgs).maybeSingle();
  if (!perfil) notFound();
  return <FormPerfil org={perfil.organizacao_id} perfil={perfil} />;
}
