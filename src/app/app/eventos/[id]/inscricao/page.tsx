import { Suspense } from "react";
import { notFound } from "next/navigation";
import { InscricaoForm } from "@/app/e/[slug]/inscricao-form";
import { Tela } from "@/components/app/tela";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { dataBR } from "@/lib/format";
import { eventoDoApp } from "@/lib/app/eventos";
import { dependentes } from "@/lib/app/membro";
import { exigirLogin } from "@/lib/auth";
import { opcoesDoEvento } from "@/lib/evento-opcoes";
import { iconeEvento } from "@/lib/evento-visual";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Inscrição" };

export default function InscricaoPage({ params }: PageProps<"/app/eventos/[id]/inscricao">) {
  return <Suspense fallback={<Carregando />}>{params.then((p) => <Inscricao id={p.id} />)}</Suspense>;
}

async function Inscricao({ id }: { id: string }) {
  const u = await exigirLogin();
  const e = await eventoDoApp(u.pessoaId, id);
  if (!e || e.tem_inscricao === false || e.status !== "publicado") notFound();
  const [{ lote, opcoes }, { data: p }, filhos] = await Promise.all([
    opcoesDoEvento(e),
    supabaseAdmin().from("pessoas").select("id, nome, cpf, telefone, email, data_nascimento, sexo").eq("id", u.pessoaId).single(),
    dependentes(u.pessoaId),
  ]);
  const inscritos = new Set(e.ingressos.map((i) => i.pessoa_id));
  return (
    <Tela area="evento" cor={e.cor}>
      <Cabecalho titulo={e.nome} sobre={lote ? `${lote.nome}, até ${dataBR(lote.fim)}` : undefined} voltar={`/app/eventos/${e.id}`} arte={iconeEvento(e.icone)} />
      {lote && p ? <InscricaoForm opcoes={opcoes} conta={{ eu: p, jaVou: inscritos.has(p.id), familia: filhos.filter((f) => !inscritos.has(f.id)) }} /> : <Vazio>Inscrições encerradas</Vazio>}
    </Tela>
  );
}
