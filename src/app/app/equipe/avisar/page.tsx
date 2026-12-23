import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Tela } from "@/components/app/tela";
import { Cabecalho, Carregando } from "@/components/ui";
import { agoraMs, haQuanto } from "@/lib/app/datas";
import { destinosDeAviso } from "@/lib/app/equipe";
import { exigirLogin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { FormAviso } from "./form";

export const metadata = { title: "Avisar" };

export default function AvisarPage() {
  return <Suspense fallback={<Carregando />}><Avisar /></Suspense>;
}

async function Avisar() {
  const u = await exigirLogin();
  const [destinos, { data: enviados }] = await Promise.all([
    destinosDeAviso(u),
    supabaseAdmin().from("comunicados").select("id, titulo, destinatarios, publicado_em").eq("autor_id", u.pessoaId).order("publicado_em", { ascending: false }).limit(5),
  ]);
  if (!destinos.length) notFound();
  const agora = agoraMs();
  return (
    <Tela area="igreja">
      <Cabecalho titulo="Avisar" arte="mural" voltar="/app/equipe" />
      <FormAviso destinos={destinos.map(({ alvo, id, nome, publicos }) => ({ alvo, id, nome, publicos }))} />
      {!!enviados?.length && (
        <section className="bloco-app">
          <h2>Enviados</h2>
          <div className="toques">
            {enviados.map((e) => <div key={e.id} className="toque !pl-5"><div><strong>{e.titulo}</strong><small>{haQuanto(e.publicado_em, agora)}, {e.destinatarios} {e.destinatarios === 1 ? "pessoa" : "pessoas"}</small></div></div>)}
          </div>
        </section>
      )}
    </Tela>
  );
}
