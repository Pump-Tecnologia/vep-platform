import { Suspense } from "react";
import Link from "next/link";
import { Tela } from "@/components/app/tela";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando, Situacao, Vazio } from "@/components/ui";
import { exigirLogin } from "@/lib/auth";
import { brl, dataBR } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Minhas compras" };

export default function ComprasPage() {
  return <Suspense fallback={<Carregando />}><Compras /></Suspense>;
}

async function Compras() {
  const u = await exigirLogin();
  const { data } = await supabaseAdmin().from("pedidos")
    .select("id, status, valor_centavos, created_at, itens_pedido!inner(quantidade, entregue_em, variacoes(produtos(nome)))")
    .eq("comprador_id", u.pessoaId).neq("status", "cancelado").order("created_at", { ascending: false }).limit(50);
  type I = { quantidade: number; entregue_em: string | null; variacoes: { produtos: { nome: string } } };
  return (
    <Tela area="loja">
      <Cabecalho titulo="Minhas compras" arte="entregar" voltar="/app/loja" />
      <div className="toques">
        {(data ?? []).map((p) => {
          const itens = p.itens_pedido as unknown as I[];
          const retirar = p.status === "pago" && itens.some((i) => !i.entregue_em);
          return (
            <Link key={p.id} href={`/loja/pedido/${p.id}?app=1`} className="toque">
              <span className="ladrilho"><Icone nome={retirar ? "camera" : "sacola"} cheio /></span>
              <div><strong>{itens.map((i) => `${i.quantidade > 1 ? `${i.quantidade}x ` : ""}${i.variacoes.produtos.nome}`).join(", ")}</strong><small>{dataBR(p.created_at)}, {brl(p.valor_centavos)}</small></div>
              {p.status === "pendente" ? <Situacao s="pendente">Pagar</Situacao> : p.status === "pago" ? <Situacao s={retirar ? "pago" : "neutro"}>{retirar ? "Retirar" : "Entregue"}</Situacao> : <Situacao s="neutro">{p.status === "expirado" ? "Expirou" : "Devolvido"}</Situacao>}
            </Link>
          );
        })}
      </div>
      {!data?.length && <Vazio>Nenhuma compra</Vazio>}
    </Tela>
  );
}
