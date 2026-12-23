import { Suspense } from "react";
import { Carregando, Cartao } from "@/components/ui";
import { organizacoesQueAdministra } from "@/lib/acessos";
import { exigirPermissao } from "@/lib/auth";
import { igrejasCom } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { FormIgreja } from "../forms";

export const metadata = { title: "Igrejas" };

export default function IgrejasPage() {
  return <Suspense fallback={<Carregando />}><Igrejas /></Suspense>;
}

async function Igrejas() {
  const u = await exigirPermissao("config.igrejas");
  const [{ data: igrejas }, adm] = await Promise.all([
    supabaseAdmin().from("igrejas").select("id, nome, cidade, uf, sede_id, endereco, pix_chave, pix_nome, youtube_url, instagram_url").in("id", igrejasCom(u.permissoes, "config.igrejas")).order("sede_id", { nullsFirst: true }).order("nome"),
    organizacoesQueAdministra(u.pessoaId),
  ]);
  return (
    <>
      {(igrejas ?? []).map((i) => (
        <Cartao key={i.id}>
          <p className="mb-2 text-xs text-suave">{i.sede_id ? "Filial" : "Sede"}</p>
          <FormIgreja igreja={i} />
        </Cartao>
      ))}
      {adm.length > 0 && <Cartao><p className="mb-2 font-medium">Nova filial</p><FormIgreja /></Cartao>}
    </>
  );
}
