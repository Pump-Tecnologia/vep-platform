import { Suspense } from "react";
import { Acao } from "@/components/acao";
import { Tela } from "@/components/app/tela";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { minhasIgrejas } from "@/lib/app/membro";
import { exigirLogin } from "@/lib/auth";
import { catalogoPublico, vendaOnlineAtiva } from "@/lib/loja/catalogo";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { LojaApp } from "./loja";

export const metadata = { title: "Loja" };

export default function LojaPage({ searchParams }: PageProps<"/app/loja">) {
  return <Suspense fallback={<Carregando />}>{searchParams.then((s) => <Loja evento={typeof s.evento === "string" ? s.evento : null} />)}</Suspense>;
}

/** Vitrine da loja da igreja. Comprar por aqui só com a venda online ligada (lojas.venda_online). */
async function Loja({ evento }: { evento: string | null }) {
  const u = await exigirLogin();
  const igrejas = await minhasIgrejas(u.pessoaId);
  const catalogos = await Promise.all(igrejas.map(async (i) => ({ igreja: i, produtos: await catalogoPublico(i.id) })));
  const loja = catalogos.find((c) => c.produtos.some((p) => !evento || p.evento_id === evento)) ?? catalogos.find((c) => c.produtos.length);
  const db = supabaseAdmin();
  const [aberta, { data: eu }, { count: pedidos }] = await Promise.all([
    loja ? vendaOnlineAtiva(loja.igreja.id) : false,
    db.from("pessoas").select("nome, cpf, telefone, email").eq("id", u.pessoaId).single(),
    db.from("pedidos").select("id, itens_pedido!inner(id)", { count: "exact", head: true }).eq("comprador_id", u.pessoaId).in("status", ["pago", "pendente"]),
  ]);
  return (
    <Tela area="loja">
      <Cabecalho titulo="Loja" sobre={igrejas.length > 1 ? loja?.igreja.nome : undefined} arte="loja" voltar="/app/mais">
        {!!pedidos && <Acao href="/app/loja/pedidos" icone="entregar" rotulo="Minhas compras" tom="faixa" />}
      </Cabecalho>
      {loja && eu ? (
        <LojaApp
          igreja={loja.igreja.slug} produtos={evento ? [...loja.produtos].sort((a, b) => Number(b.evento_id === evento) - Number(a.evento_id === evento)) : loja.produtos}
          aberta={aberta} eu={{ nome: eu.nome, cpf: eu.cpf ?? "", telefone: eu.telefone ?? "", email: eu.email }}
        />
      ) : <Vazio>Nada à venda agora</Vazio>}
    </Tela>
  );
}
