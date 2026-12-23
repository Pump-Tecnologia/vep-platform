import { Suspense } from "react";
import { AcaoSegura } from "@/components/acao-segura";
import { Tela } from "@/components/app/tela";
import { Cabecalho, Carregando, Situacao } from "@/components/ui";
import { agoraMs, haQuanto } from "@/lib/app/datas";
import { exigirLogin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cancelarPedido } from "@/modulos/app/acoes";
import { STATUS_PEDIDO, TIPO_PEDIDO } from "@/modulos/app/pedidos";
import { FormCuidado } from "./form";

export const metadata = { title: "Oração e conversa" };

export default function CuidadoPage() {
  return <Suspense fallback={<Carregando />}><Cuidado /></Suspense>;
}

async function Cuidado() {
  const u = await exigirLogin();
  const agora = agoraMs();
  const db = supabaseAdmin();
  const [{ data }, { data: celula }] = await Promise.all([
    db.from("solicitacoes").select("id, tipo, texto, status, resposta, created_at, responsavel:pessoas!solicitacoes_responsavel_id_fkey(nome)")
      .eq("pessoa_id", u.pessoaId).in("tipo", ["oracao", "conversa", "batismo", "visita"]).neq("status", "cancelada").order("created_at", { ascending: false }).limit(30),
    db.from("celula_participantes").select("celula_id").eq("pessoa_id", u.pessoaId).is("ate", null).maybeSingle(),
  ]);
  return (
    <Tela area="eventos">
      <Cabecalho titulo="Oração e conversa" arte="cuidado" voltar="/app/mais" />
      <FormCuidado temCelula={!!celula} />
      {(data ?? []).map((p) => (
        <article key={p.id} className="recado">
          <header><span>{TIPO_PEDIDO[p.tipo].nome}, {haQuanto(p.created_at, agora)}</span><Situacao s={p.status === "aberta" ? "pendente" : p.status === "concluida" ? "ok" : "enviado"}>{STATUS_PEDIDO[p.status]}</Situacao></header>
          {p.texto && <p>{p.texto}</p>}
          {p.resposta && <p className="mt-1 rounded-lg bg-cor-leve p-3">{p.resposta}<small className="mt-1 block text-suave">{(p.responsavel as unknown as { nome: string } | null)?.nome}</small></p>}
          {["aberta", "em_andamento"].includes(p.status) && (
            <form action={cancelarPedido} className="self-end"><input type="hidden" name="id" value={p.id} /><AcaoSegura icone="fechar" rotulo="Retirar pedido" /></form>
          )}
        </article>
      ))}
    </Tela>
  );
}
