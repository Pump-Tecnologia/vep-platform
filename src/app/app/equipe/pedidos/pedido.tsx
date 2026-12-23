"use client";

import { useState } from "react";
import { Acao } from "@/components/acao";
import { AcaoSegura } from "@/components/acao-segura";
import { Icone } from "@/components/icone";
import { Situacao } from "@/components/ui";
import { useFormulario } from "@/components/usar-formulario";
import { linkWhats } from "@/lib/format";
import { TIPO_PEDIDO } from "@/modulos/app/pedidos";
import { responderPedido, type Resultado } from "@/modulos/equipe/acoes";

interface P {
  id: string; tipo: string; texto: string | null; nome: string; telefone: string | null; ministerio: string | null; ha: string;
  /** "mim", nome de quem pegou, ou null. */
  com: string | null;
  cadastro: { nome: string; celula: string | null } | null;
}

export function CartaoPedido({ p }: { p: P }) {
  const [r, enviar, enviando] = useFormulario<Resultado>(responderPedido);
  const [acao, setAcao] = useState<"concluir" | "recusar">("concluir");
  const [respondendo, setRespondendo] = useState(false);
  const sim = { servir: "Aceitar no ministério", conta: "É a mesma pessoa, juntar", exclusao: "Dados apagados" }[p.tipo] ?? "Atendido";
  const nao = { conta: "São pessoas diferentes", servir: "Agora não" }[p.tipo] ?? "Encerrar sem atender";
  return (
    <form onSubmit={enviar} className="superficie flex flex-col gap-3 rounded-xl p-4">
      <input type="hidden" name="id" value={p.id} />
      <div className="flex items-center gap-3">
        <span className="ladrilho"><Icone nome={TIPO_PEDIDO[p.tipo].icone} cheio /></span>
        <div className="min-w-0 flex-1"><p className="font-semibold">{p.nome}</p><p className="text-sm text-suave">{p.tipo === "servir" ? p.ministerio : TIPO_PEDIDO[p.tipo].nome}, {p.ha}</p></div>
        {p.com && <Situacao s="em_andamento">{p.com === "mim" ? "Com você" : `Com ${p.com.split(" ")[0]}`}</Situacao>}
      </div>
      {p.texto && <p className="whitespace-pre-line break-words">{p.texto}</p>}
      {p.cadastro && <p className="rounded-lg bg-cor-leve p-3">Já existe <strong>{p.cadastro.nome}</strong>{p.cadastro.celula && `, da célula ${p.cadastro.celula}`}, com o mesmo telefone</p>}
      {respondendo && p.tipo !== "conta" && <textarea name="resposta" autoFocus rows={3} maxLength={2000} className="campo" placeholder="Resposta (opcional)" aria-label="Resposta" />}
      {r?.erro && <p role="alert" className="text-sm text-erro">{r.erro}</p>}
      <input type="hidden" name="acao" value={respondendo || p.tipo === "conta" ? acao : "assumir"} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {p.telefone && <span className="mr-auto"><Acao href={linkWhats(p.telefone)} externo icone="whatsapp" rotulo="Chamar no WhatsApp" tom="suave" /></span>}
        {respondendo ? (
          <>
            <Acao type="button" onClick={() => setRespondendo(false)} icone="fechar" rotulo="Voltar" tom="suave" />
            <Acao disabled={enviando} icone="enviar" rotulo={acao === "concluir" ? sim : nao} />
          </>
        ) : p.tipo === "conta" ? (
          <>
            <span onPointerDown={() => setAcao("recusar")} onFocus={() => setAcao("recusar")}><AcaoSegura disabled={enviando} icone="cancelar" rotulo={nao} tom="suave" /></span>
            <span onPointerDown={() => setAcao("concluir")} onFocus={() => setAcao("concluir")}><AcaoSegura disabled={enviando} icone="conferir" rotulo={sim} tom="cheio" /></span>
          </>
        ) : (
          <>
            <Acao type="button" onClick={() => { setAcao("recusar"); setRespondendo(true); }} icone="cancelar" rotulo={nao} tom="suave" />
            {!p.com && <Acao disabled={enviando} icone="servir" rotulo="Eu cuido" tom="suave" />}
            <Acao type="button" onClick={() => { setAcao("concluir"); setRespondendo(true); }} icone="confirmar" rotulo={sim} />
          </>
        )}
      </div>
    </form>
  );
}
