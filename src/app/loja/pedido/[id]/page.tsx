import { Espaco, Faixa, FaixaVazia } from "@/components/ui";
import { Acao } from "@/components/acao";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { brl } from "@/lib/format";
import { AutoRefresh, CopiarPix } from "@/app/pedido/[id]/cliente";

export const metadata = { title: "Seu pedido" };

export default function PedidoLojaPage({ params, searchParams }: PageProps<"/loja/pedido/[id]">) {
  return (
    <Espaco area="loja" estreito>
      <Suspense fallback={<FaixaVazia />}>
        <Pedido params={params} searchParams={searchParams} />
      </Suspense>
    </Espaco>
  );
}

type Item = { id: string; quantidade: number; valor_unitario_centavos: number; entregue_em: string | null; variacoes: { nome: string; produtos: { nome: string } } };

async function Pedido({
  params,
  searchParams,
}: {
  params: PageProps<"/loja/pedido/[id]">["params"];
  searchParams: PageProps<"/loja/pedido/[id]">["searchParams"];
}) {
  const { id } = await params;
  const { pdv, app } = await searchParams;
  const voltar = app === "1" ? "/app/loja/pedidos" : undefined;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();

  const { data: pedido } = await supabaseAdmin()
    .from("pedidos")
    .select(
      "id, igreja_id, status, valor_centavos, codigo_retirada, igrejas(nome), itens_pedido(id, quantidade, valor_unitario_centavos, entregue_em, variacoes(nome, produtos(nome))), pagamentos(forma, status, invoice_url, pix_copia_cola, pix_qr_base64, created_at)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!pedido || !pedido.itens_pedido?.length) notFound();

  const itens = pedido.itens_pedido as unknown as Item[];
  const igreja = (pedido.igrejas as unknown as { nome: string })?.nome;
  const pagamento = [...(pedido.pagamentos ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const entregue = itens.every((i) => i.entregue_em);
  const voltarPdv = typeof pdv === "string" && /^[0-9a-f-]{36}$/.test(pdv) && (
    <Acao href={`/painel/loja/${pdv}/pdv`} icone="mais" rotulo="Nova venda" tom="suave" className="self-center" />
  );

  const lista = (
    <ul className="flex flex-col gap-1 rounded-xl superficie p-4 text-sm">
      {itens.map((i) => (
        <li key={i.id} className="flex justify-between gap-2">
          <span>
            {i.quantidade}× {i.variacoes.produtos.nome} ({i.variacoes.nome})
          </span>
          <span>{brl(i.valor_unitario_centavos * i.quantidade)}</span>
        </li>
      ))}
      <li className="mt-1 flex justify-between pt-2 font-semibold">
        <span>Total</span>
        <span>{brl(pedido.valor_centavos)}</span>
      </li>
    </ul>
  );

  if (pedido.status === "pago") {
    const qr = await QRCode.toDataURL(pedido.codigo_retirada, { margin: 1, width: 320 });
    return (
      <>
        <Faixa titulo={entregue ? "Pedido entregue" : "Pagamento confirmado"} voltar={voltar} sobre={igreja} arte="loja" />
        {!entregue && (
          <div className="flex flex-col items-center gap-2 rounded-xl superficie p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="QR code de retirada" width={220} height={220} />
            <p className="font-mono text-3xl font-bold tracking-widest">{pedido.codigo_retirada}</p>
          </div>
        )}
        {lista}
        {voltarPdv}
      </>
    );
  }

  if (pedido.status !== "pendente") {
    return (
      <>
        <Faixa titulo={`Pedido ${pedido.status}`} voltar={voltar} sobre={pedido.status === "expirado" ? "O prazo de pagamento acabou e os itens voltaram pro estoque." : "Fale com a loja da igreja se precisar de ajuda."} arte="loja" />
        {lista}
        {voltarPdv}
      </>
    );
  }

  return (
    <>
      <AutoRefresh segundos={5} />
      <Faixa titulo={brl(pedido.valor_centavos)} voltar={voltar} sobre={igreja} arte="loja" />
      {lista}
      {pagamento?.forma === "PIX" && pagamento.pix_qr_base64 && (
        <div className="flex flex-col items-center gap-3 rounded-xl superficie p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${pagamento.pix_qr_base64}`} alt="QR code PIX" width={240} height={240} />
          {pagamento.pix_copia_cola && <CopiarPix codigo={pagamento.pix_copia_cola} />}
        </div>
      )}
      {pagamento?.invoice_url && pagamento.forma !== "PIX" && (
        <Acao href={pagamento.invoice_url} externo icone={pagamento.forma === "CREDIT_CARD" ? "cartao" : "boleto"} rotulo={pagamento.forma === "CREDIT_CARD" ? "Pagar com cartão" : "Abrir boleto"} className="acao-grande">{brl(pedido.valor_centavos)}</Acao>
      )}
      {voltarPdv}
    </>
  );
}
