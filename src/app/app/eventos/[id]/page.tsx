import { Suspense } from "react";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Acao } from "@/components/acao";
import { GuardarTela } from "@/components/app/offline";
import { Tela } from "@/components/app/tela";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando } from "@/components/ui";
import { agoraMs, horaDe, periodo } from "@/lib/app/datas";
import { eventoDoApp, programaDoEvento } from "@/lib/app/eventos";
import { exigirLogin } from "@/lib/auth";
import { opcoesDoEvento } from "@/lib/evento-opcoes";
import { iconeEvento } from "@/lib/evento-visual";
import { brl, linkWhats } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ListaLevar, Ingressos, Programa } from "./partes";
import { Compartilhar } from "@/components/app/compartilhar";

export const metadata = { title: "Evento" };

export default function EventoPage({ params }: PageProps<"/app/eventos/[id]">) {
  return <Suspense fallback={<Carregando />}>{params.then((p) => <Evento id={p.id} />)}</Suspense>;
}

/** Tudo do evento numa tela só, de propósito: guardada uma vez, funciona inteira sem sinal. */
async function Evento({ id }: { id: string }) {
  const u = await exigirLogin();
  const e = await eventoDoApp(u.pessoaId, id);
  if (!e) notFound();
  const agora = agoraMs();
  const passou = Date.parse(e.fim) < agora;
  const comInscricao = e.tem_inscricao !== false && e.status === "publicado" && !passou;
  const [{ programa, infos }, venda, { count: produtos }] = await Promise.all([
    programaDoEvento(e.id),
    comInscricao ? opcoesDoEvento(e) : null,
    supabaseAdmin().from("produtos").select("id", { count: "exact", head: true }).eq("evento_id", e.id).eq("ativo", true),
  ]);
  const confirmados = e.ingressos.filter((i) => i.status === "confirmada");
  const pendentes = [...new Map(e.ingressos.filter((i) => i.status === "pendente").map((i) => [i.pedido_id, i])).keys()];
  const qrs = await Promise.all(confirmados.map((i) => QRCode.toString(i.codigo, { type: "svg", margin: 0, errorCorrectionLevel: "M" })));
  const precos = venda?.lote ? venda.opcoes.tipos.map((t) => t.valor).filter((v): v is number => v != null) : [];
  const levar = infos.filter((i) => i.tipo === "levar");
  const contatos = infos.filter((i) => i.tipo === "contato");
  const papeis = infos.filter((i) => i.tipo === "regra" || i.tipo === "arquivo");

  return (
    <Tela area="evento" cor={e.cor}>
      <Cabecalho titulo={e.nome} sobre={periodo(e.inicio, e.fim)} voltar="/app/eventos" arte={iconeEvento(e.icone)}>
        <Compartilhar titulo={e.nome} caminho={`/e/${e.slug}`} />
      </Cabecalho>
      {confirmados.length > 0 && <GuardarTela />}

      {pendentes.map((p) => (
        <Acao key={p} href={`/pedido/${p}?app=1`} icone="receber" rotulo="Pagar" className="acao-grande !w-full">Pagamento pendente</Acao>
      ))}

      {confirmados.length > 0 && (
        <Ingressos
          lista={confirmados.map((i, k) => ({
            id: i.id, nome: i.nome, tipo: i.tipo, qr: qrs[k], entrou: i.entrou, alerta: i.menorSemAutorizacao ? "Falta a autorização do responsável" : null,
            dados: [
              i.quarto && { nome: "Quarto", valor: [i.quarto.nome, i.quarto.bloco].filter(Boolean).join(", ") },
              i.onibus && { nome: i.onibus.nome, valor: [i.onibus.saida_em && horaDe(i.onibus.saida_em), i.onibus.local].filter(Boolean).join(", ") },
            ].filter((d) => !!d),
          }))}
        />
      )}

      {!e.ingressos.length && e.descricao && <p className="whitespace-pre-line text-lg">{e.descricao}</p>}
      {comInscricao && venda?.lote && (
        e.ingressos.length
          ? <Acao href={`/app/eventos/${e.id}/inscricao`} icone="mais" rotulo="Inscrever mais alguém" tom="suave" className="self-center">Mais alguém</Acao>
          : <Acao href={`/app/eventos/${e.id}/inscricao`} icone="ingresso" rotulo="Fazer inscrição" className="acao-grande !w-full">{precos.length ? (Math.max(...precos) ? `Inscrição, ${brl(Math.max(...precos))}` : "Inscrição gratuita") : "Inscrição"}</Acao>
      )}

      {programa.length > 0 && <Programa itens={programa} agora={agora} />}

      {e.local && (
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.local)}`} target="_blank" rel="noreferrer" className="toque">
          <span className="ladrilho"><Icone nome="local" cheio /></span>
          <div><strong className="!whitespace-normal">{e.local}</strong></div>
          <Icone nome="abrir" />
        </a>
      )}

      {levar.length > 0 && <ListaLevar evento={e.id} itens={levar} />}

      {(contatos.length > 0 || papeis.length > 0 || !!produtos) && (
        <div className="toques">
          {!!produtos && (
            <a href={`/app/loja?evento=${e.id}`} className="toque">
              <span className="ladrilho"><Icone nome="produtos" cheio /></span>
              <div><strong>Loja do evento</strong></div><Icone nome="ir" />
            </a>
          )}
          {papeis.map((i) => i.url
            ? <a key={i.id} href={i.url} target="_blank" rel="noreferrer" className="toque"><span className="ladrilho"><Icone nome={i.tipo === "regra" ? "regra" : "arquivo"} cheio /></span><div><strong>{i.titulo}</strong>{i.texto && <small>{i.texto}</small>}</div><Icone nome="abrir" /></a>
            : (
              <details key={i.id} className="rounded-xl superficie">
                <summary className="toque"><span className="ladrilho"><Icone nome="regra" cheio /></span><div><strong>{i.titulo}</strong></div><Icone nome="seta" /></summary>
                {i.texto && <p className="whitespace-pre-line px-5 pb-5">{i.texto}</p>}
              </details>
            ))}
          {contatos.map((i) => (
            <a key={i.id} href={i.telefone ? linkWhats(i.telefone) : (i.url ?? undefined)} target="_blank" rel="noreferrer" className="toque">
              <span className="ladrilho"><Icone nome="whatsapp" cheio /></span>
              <div><strong>{i.titulo}</strong>{i.texto && <small>{i.texto}</small>}</div>
            </a>
          ))}
        </div>
      )}
    </Tela>
  );
}
