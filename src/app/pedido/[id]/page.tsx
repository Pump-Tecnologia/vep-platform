import { Suspense } from "react";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { brl } from "@/lib/format";
import { AutoRefresh, CopiarPix, NovaCobranca } from "./cliente";

export const metadata = { title: "Seu pedido" };

export default function PedidoPage({ params, searchParams }: PageProps<"/pedido/[id]">) {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 p-4 sm:p-6">
      <Suspense fallback={<p className="p-6 text-slate-500">Carregando pedido…</p>}>
        <Pedido params={params} searchParams={searchParams} />
      </Suspense>
    </main>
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
  const balcao = (await searchParams).balcao === "1";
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
  const novaVenda = balcao && todas[0] && (
    <a href={`/painel/eventos/${todas[0].evento_id}/balcao`} className="rounded-xl border border-slate-900 py-3 text-center font-semibold">
      Nova venda no balcão
    </a>
  );

  if (pedido.status === "pago") {
    const qrs = await Promise.all(inscricoes.map((i) => QRCode.toDataURL(i.codigo, { margin: 1, width: 320 })));
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Inscrição confirmada 🙌</h1>
        <p className="text-slate-600">
          Apresente o QR code de cada participante na chegada do {evento}. Salve esta página ou tire um print.
        </p>
        {inscricoes.map((i, k) => (
          <div key={i.id} className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrs[k]} alt={`QR code de ${i.pessoas.nome}`} width={240} height={240} />
            <p className="text-lg font-semibold">{i.pessoas.nome}</p>
            <p className="text-sm text-slate-500">{i.tipos_ingresso.nome}</p>
          </div>
        ))}
        {novaVenda}
      </div>
    );
  }

  if (pedido.status !== "pendente") {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h1 className="text-xl font-semibold">Pedido {pedido.status}</h1>
        <p className="text-slate-600">Fale com a secretaria da igreja se precisar de ajuda.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <AutoRefresh segundos={5} />
      <h1 className="text-2xl font-semibold">Falta só o pagamento</h1>
      <p className="text-slate-600">
        {evento} · {inscricoes.length} participante(s) · <strong>{brl(pedido.valor_centavos)}</strong>
      </p>
      {pedido.expira_em && (
        <p className="text-sm text-slate-500">
          Vaga reservada até{" "}
          {new Date(pedido.expira_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}.
        </p>
      )}
      {!cobrancaValida && <p className="rounded-xl bg-amber-50 p-3 text-amber-900">A cobrança anterior venceu. Escolha como pagar:</p>}
      {cobrancaValida && pagamento?.forma === "PIX" && pagamento.pix_qr_base64 && (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${pagamento.pix_qr_base64}`} alt="QR code PIX" width={240} height={240} />
          {pagamento.pix_copia_cola && <CopiarPix codigo={pagamento.pix_copia_cola} />}
        </div>
      )}
      {cobrancaValida && pagamento?.invoice_url && (
        <a
          href={pagamento.invoice_url}
          target="_blank"
          rel="noreferrer"
          className="rounded-xl bg-slate-900 py-4 text-center text-lg font-semibold text-white"
        >
          {pagamento.forma === "CREDIT_CARD" ? "Pagar com cartão" : pagamento.forma === "BOLETO" ? "Abrir boleto" : "Abrir fatura"}
        </a>
      )}
      {!balcao && <NovaCobranca pedidoId={pedido.id} formaAtual={cobrancaValida ? pagamento!.forma : null} />}
      <p className="text-center text-sm text-slate-500">Esta página atualiza sozinha quando o pagamento cair.</p>
      {novaVenda}
    </div>
  );
}
