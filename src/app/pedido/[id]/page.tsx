import { Espaco, Faixa, FaixaVazia } from "@/components/ui";
import { Acao } from "@/components/acao";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { brl } from "@/lib/format";
import { AutoRefresh, CopiarPix, NovaCobranca } from "./cliente";

export const metadata = { title: "Seu pedido" };

export default function PedidoPage({ params, searchParams }: PageProps<"/pedido/[id]">) {
  return (
    <Espaco area="evento" estreito>
      <Suspense fallback={<FaixaVazia />}>
        <Pedido params={params} searchParams={searchParams} />
      </Suspense>
    </Espaco>
  );
}

async function Pedido({
  params,
  searchParams,
}: {
  params: PageProps<"/pedido/[id]">["params"];
  searchParams: PageProps<"/pedido/[id]">["searchParams"];
}) {
  const { id } = await params;
  const busca = await searchParams;
  const balcao = busca.balcao === "1";
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = supabaseAdmin();

  const { data: pedido } = await db
    .from("pedidos")
    .select(
      "id, status, valor_centavos, expira_em, inscricoes(evento_id, id, codigo, status, pessoas(nome), tipos_ingresso(nome), eventos(nome)), pagamentos(forma, status, gateway, vencimento, invoice_url, pix_copia_cola, pix_qr_base64, parcelas, created_at)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!pedido) notFound();

  type Insc = { evento_id: string; id: string; codigo: string; status: string; pessoas: { nome: string }; tipos_ingresso: { nome: string }; eventos: { nome: string } };
  const todas = pedido.inscricoes as unknown as Insc[];
  const inscricoes = todas.filter((i) => i.status !== "cancelada");
  // Cobrança em aberto mais recente (pode ter sido trocada por uma nova)
  const pagamento = [...(pedido.pagamentos ?? [])]
    .filter((p) => p.gateway === "asaas" && p.status === "pendente")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const cobrancaValida = !!pagamento && (!pagamento.vencimento || pagamento.vencimento >= hoje);
  const evento = todas[0]?.eventos.nome ?? "Pedido";
  const voltar = busca.app === "1" && todas[0] ? `/app/eventos/${todas[0].evento_id}` : undefined;
  const novaVenda = balcao && todas[0] && (
    <Acao href={`/painel/eventos/${todas[0].evento_id}/balcao`} icone="mais" rotulo="Nova venda no balcão" tom="suave" className="self-center" />
  );

  if (pedido.status === "pago") {
    const qrs = await Promise.all(inscricoes.map((i) => QRCode.toDataURL(i.codigo, { margin: 1, width: 320 })));
    return (
      <>
        <Faixa titulo="Inscrição confirmada" voltar={voltar} sobre={evento} arte="ingresso" />
        {inscricoes.map((i, k) => (
          <div key={i.id} className="flex flex-col items-center gap-2 rounded-xl superficie p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrs[k]} alt={`QR code de ${i.pessoas.nome}`} width={240} height={240} />
            <p className="text-lg font-semibold">{i.pessoas.nome}</p>
            <p className="text-sm text-suave">{i.tipos_ingresso.nome}</p>
          </div>
        ))}
        {novaVenda}
      </>
    );
  }

  if (pedido.status !== "pendente") {
    return (
      <Faixa titulo={`Pedido ${pedido.status}`} voltar={voltar} sobre="Fale com a secretaria da igreja" />
    );
  }

  return (
    <>
      <AutoRefresh segundos={5} />
      <Faixa titulo={brl(pedido.valor_centavos)} voltar={voltar} sobre={`${evento}, ${inscricoes.length} ${inscricoes.length === 1 ? "participante" : "participantes"}`} arte="ingresso" />
      {pedido.expira_em && (
        <p className="text-sm text-suave">
          Reservado até{" "}
          {new Date(pedido.expira_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}.
        </p>
      )}
      {!cobrancaValida && <p className="rounded-xl bg-atencao-leve p-3 text-atencao">A cobrança venceu</p>}
      {cobrancaValida && pagamento?.forma === "PIX" && pagamento.pix_qr_base64 && (
        <div className="flex flex-col items-center gap-3 rounded-xl superficie p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${pagamento.pix_qr_base64}`} alt="QR code PIX" width={240} height={240} />
          {pagamento.pix_copia_cola && <CopiarPix codigo={pagamento.pix_copia_cola} />}
        </div>
      )}
      {cobrancaValida && pagamento?.invoice_url && (
        <Acao href={pagamento.invoice_url} externo icone={pagamento.forma === "CREDIT_CARD" ? "cartao" : "boleto"} rotulo={pagamento.forma === "CREDIT_CARD" ? "Pagar com cartão" : "Abrir boleto"} className="acao-grande">{brl(pedido.valor_centavos)}</Acao>
      )}
      {!balcao && <NovaCobranca pedidoId={pedido.id} formaAtual={cobrancaValida ? pagamento!.forma : null} />}
      {novaVenda}
    </>
  );
}
