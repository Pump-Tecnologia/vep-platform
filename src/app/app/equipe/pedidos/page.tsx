import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Tela } from "@/components/app/tela";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando, Situacao, Vazio } from "@/components/ui";
import { agoraMs, haQuanto } from "@/lib/app/datas";
import { alcanceEquipe, pedidosDaEquipe } from "@/lib/app/equipe";
import { exigirLogin } from "@/lib/auth";
import { STATUS_PEDIDO, TIPO_PEDIDO } from "@/modulos/app/pedidos";
import { CartaoPedido } from "./pedido";

export const metadata = { title: "Pedidos" };

export default function PedidosPage() {
  return <Suspense fallback={<Carregando />}><Pedidos /></Suspense>;
}

async function Pedidos() {
  const u = await exigirLogin();
  if (!(await alcanceEquipe(u)).pedidos) notFound();
  const [abertos, fechados] = await Promise.all([pedidosDaEquipe(u, "abertos"), pedidosDaEquipe(u, "fechados")]);
  const agora = agoraMs();
  const peso = (p: (typeof abertos)[number]) => (p.responsavel_id === u.pessoaId ? 0 : p.status === "aberta" ? 1 : 2);
  return (
    <Tela area="eventos">
      <Cabecalho titulo="Pedidos" arte="cuidado" voltar="/app/equipe" />
      {[...abertos].sort((a, b) => peso(a) - peso(b)).map((p) => (
        <CartaoPedido key={p.id} p={{
          id: p.id, tipo: p.tipo, texto: p.texto, nome: p.pessoa.nome, telefone: p.pessoa.telefone, ministerio: p.ministerio?.nome ?? null, ha: haQuanto(p.created_at, agora),
          com: p.responsavel_id === u.pessoaId ? "mim" : (p.responsavel?.nome ?? null),
          cadastro: p.cadastro && { nome: p.cadastro.nome, celula: p.cadastro.celula_participantes.find((c) => !c.ate)?.celulas.nome ?? null },
        }} />
      ))}
      {!abertos.length && <Vazio>Tudo respondido</Vazio>}
      {fechados.length > 0 && (
        <details className="bloco-app">
          <summary className="titulo-app cursor-pointer">Respondidos<Icone nome="seta" /></summary>
          <div className="toques mt-3">
            {fechados.map((p) => (
              <div key={p.id} className="toque">
                <span className="ladrilho"><Icone nome={TIPO_PEDIDO[p.tipo].icone} cheio /></span>
                <div><strong>{p.pessoa.nome}</strong><small>{TIPO_PEDIDO[p.tipo].nome}, {haQuanto(p.updated_at, agora)}</small></div>
                <Situacao s={p.status === "concluida" ? "pago" : "neutro"}>{STATUS_PEDIDO[p.status]}</Situacao>
              </div>
            ))}
          </div>
        </details>
      )}
    </Tela>
  );
}
