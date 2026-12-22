import { Suspense } from "react";
import Link from "next/link";
import { Cabecalho, Carregando, Cartao, Vazio } from "@/components/ui";
import { exigirLogin } from "@/lib/auth";
import { dataBR } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Meus ingressos" };

export default function IngressosPage() {
  return <Suspense fallback={<Carregando />}><Ingressos /></Suspense>;
}

async function Ingressos() {
  const u = await exigirLogin();
  const { data } = await supabaseAdmin()
    .from("pedidos")
    .select("id, status, inscricoes!inner(id, status, pessoas(nome), eventos(nome, inicio))")
    .eq("comprador_id", u.pessoaId)
    .neq("inscricoes.status", "cancelada")
    .order("created_at", { ascending: false });
  type I = { id: string; pessoas: { nome: string }; eventos: { nome: string; inicio: string } };
  return (
    <>
      <Cabecalho titulo="Meus ingressos" voltar="/app/perfil" />
      {(data ?? []).map((p) => {
        const itens = p.inscricoes as unknown as I[];
        return (
          <Link key={p.id} href={`/pedido/${p.id}`}>
            <Cartao className="hover:border-slate-400">
              <p className="font-medium">{itens[0].eventos.nome}</p>
              <p className="text-sm text-slate-600">{dataBR(itens[0].eventos.inicio)} · {itens.map((i) => i.pessoas.nome).join(", ")}</p>
              <p className="text-sm text-slate-500">{p.status === "pago" ? "Pago: ver QR code" : p.status}</p>
            </Cartao>
          </Link>
        );
      })}
      {!data?.length && <Vazio>Você ainda não comprou nenhum ingresso.</Vazio>}
    </>
  );
}
