import { Suspense } from "react";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { brl } from "@/lib/format";
import { AutoRefresh, CopiarPix } from "@/app/pedido/[id]/cliente";

export const metadata = { title: "Seu pedido" };

export default function PedidoLojaPage({ params, searchParams }: PageProps<"/loja/pedido/[id]">) {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 p-4 sm:p-6">
      <Suspense fallback={<p className="p-6 text-slate-500">Carregando pedido…</p>}>
        <Pedido params={params} searchParams={searchParams} />
      </Suspense>
    </main>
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
  const pdv = (await searchParams).pdv;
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
    <a href={`/painel/loja/${pdv}/pdv`} className="rounded-xl border border-slate-900 py-3 text-center font-semibold">
      Nova venda
    </a>
  );

  const lista = (
    <ul className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-white p-4 text-sm">
      {itens.map((i) => (
        <li key={i.id} className="flex justify-between gap-2">
          <span>
            {i.quantidade}× {i.variacoes.produtos.nome} ({i.variacoes.nome})
          </span>
          <span>{brl(i.valor_unitario_centavos * i.quantidade)}</span>
        </li>
      ))}
      <li className="mt-1 flex justify-between border-t border-slate-200 pt-2 font-semibold">
        <span>Total</span>
        <span>{brl(pedido.valor_centavos)}</span>
      </li>
    </ul>
  );

  if (pedido.status === "pago") {
    const qr = await QRCode.toDataURL(pedido.codigo_retirada, { margin: 1, width: 320 });
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">{entregue ? "Pedido entregue ✅" : "Pagamento confirmado 🙌"}</h1>
        {!entregue && (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="QR code de retirada" width={220} height={220} />
            <p className="font-mono text-3xl font-bold tracking-widest">{pedido.codigo_retirada}</p>
            <p className="text-center text-sm text-slate-600">
              Mostre este código na loja {igreja ? `da ${igreja}` : "da igreja"} para retirar. Tire um print.
            </p>
          </div>
        )}
        {lista}
        {voltarPdv}
      </div>
    );
  }

  if (pedido.status !== "pendente") {
    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h1 className="text-xl font-semibold">Pedido {pedido.status}</h1>
          <p className="text-slate-600">
            {pedido.status === "expirado" ? "O prazo de pagamento acabou e os itens voltaram pro estoque." : "Fale com a loja da igreja se precisar de ajuda."}
          </p>
        </div>
        {lista}
        {voltarPdv}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <AutoRefresh segundos={5} />
      <h1 className="text-2xl font-semibold">Falta só o pagamento</h1>
      {lista}
      {pagamento?.forma === "PIX" && pagamento.pix_qr_base64 && (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${pagamento.pix_qr_base64}`} alt="QR code PIX" width={240} height={240} />
          {pagamento.pix_copia_cola && <CopiarPix codigo={pagamento.pix_copia_cola} />}
        </div>
      )}
      {pagamento?.invoice_url && pagamento.forma !== "PIX" && (
        <a href={pagamento.invoice_url} target="_blank" rel="noreferrer" className="rounded-xl bg-slate-900 py-4 text-center text-lg font-semibold text-white">
          {pagamento.forma === "CREDIT_CARD" ? "Pagar com cartão" : "Abrir boleto"}
        </a>
      )}
      <p className="text-center text-sm text-slate-500">Esta página atualiza sozinha quando o pagamento cair.</p>
      {voltarPdv}
    </div>
  );
}
