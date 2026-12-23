import { Acao } from "@/components/acao";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cabecalho, Carregando, Cartao, Vazio } from "@/components/ui";
import { exigirLogin } from "@/lib/auth";
import { celulasLideradas } from "@/lib/celulas/acesso";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { quando } from "@/modulos/celulas/ui";

export const metadata = { title: "Minha célula" };

export default function MinhaCelulaPage() {
  return <Suspense fallback={<Carregando />}><MinhaCelula /></Suspense>;
}

async function MinhaCelula() {
  const u = await exigirLogin();
  const lidera = await celulasLideradas(u.pessoaId);
  if (lidera.length === 1) redirect(`/app/celula/${lidera[0]}`);
  const db = supabaseAdmin();
  const { data: p } = await db
    .from("celula_participantes")
    .select("celulas(id, nome, fuso, bairro, cidade)")
    .eq("pessoa_id", u.pessoaId)
    .is("ate", null)
    .maybeSingle();
  const c = p?.celulas as unknown as { id: string; nome: string; fuso: string; bairro: string | null; cidade: string | null } | undefined;
  if (!c) {
    return (
      <>
        <Cabecalho titulo="Minha célula" />
        <Vazio>Você ainda não está em uma célula.</Vazio>
        <Acao href="/encontrar-celula" icone="buscar" rotulo="Encontrar uma célula perto de mim" tom="suave" />
      </>
    );
  }
  const [{ data: proximo }, { data: lideres }] = await Promise.all([
    db.from("encontros").select("inicio, estudo_id, estudos(titulo)").eq("celula_id", c.id).eq("status", "previsto").gt("inicio", new Date().toISOString()).order("inicio").limit(1).maybeSingle(),
    db.from("celula_participantes").select("pessoas(nome, telefone)").eq("celula_id", c.id).is("ate", null).eq("funcao", "lider"),
  ]);
  return (
    <>
      <Cabecalho titulo={c.nome} arte="celulas" />
      <Cartao>
        <p className="font-medium">{proximo ? `Próximo encontro: ${quando(proximo.inicio, c.fuso)}` : "Nenhum encontro agendado"}</p>
        <p className="text-sm text-suave">{[c.bairro, c.cidade].filter(Boolean).join(", ")}</p>
        {proximo?.estudo_id && (
          <Link href={`/app/estudos/${proximo.estudo_id}`} className="mt-2 inline-block text-sm">
            Estudo: {(proximo.estudos as unknown as { titulo: string } | null)?.titulo}
          </Link>
        )}
      </Cartao>
      {(lideres ?? []).map((l, i) => {
        const x = l.pessoas as unknown as { nome: string; telefone: string | null };
        return (
          <Cartao key={i} className="flex items-center justify-between">
            <span><span className="block text-xs text-suave">Líder</span>{x.nome}</span>
            {x.telefone && <Acao href={`https://wa.me/55${x.telefone}`} externo icone="whatsapp" rotulo="Chamar no WhatsApp" tom="suave" />}
          </Cartao>
        );
      })}
    </>
  );
}
