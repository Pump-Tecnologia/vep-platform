"use client";

import { Situacao } from "@/components/ui";
import { useMemo, useState } from "react";
import { brl, FORMA, ORIGEM } from "@/lib/format";
import Link from "next/link";
import type { ItemRoster } from "@/lib/roster";

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const FILTROS: ["" | ItemRoster["status"], string][] = [["", "Todas"], ["confirmada", "Confirmadas"], ["pendente", "Pendentes"], ["cancelada", "Canceladas"]];

export function TabelaInscricoes({ itens, abrePedido, children }: { itens: ItemRoster[]; abrePedido: boolean; children?: React.ReactNode }) {
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState<"" | ItemRoster["status"]>("");

  const filtrados = useMemo(() => {
    const q = semAcento(busca.trim());
    const dig = busca.replace(/\D/g, "");
    return itens.filter(
      (i) =>
        (!status || i.status === status) &&
        (!q || semAcento(i.nome).includes(q) || (dig.length >= 3 && ((i.telefone ?? "").includes(dig) || (i.cpf_final ?? "").includes(dig)))),
    );
  }, [itens, busca, status]);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <input
          className="campo flex-1 basis-60"
          placeholder="Nome, telefone ou final do CPF"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        {children}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Situação">
        {FILTROS.map(([v, nome]) => (
          <button key={v} type="button" className="escolha" aria-pressed={status === v} onClick={() => setStatus(v)}>
            {nome} <small className="opacity-75">{v ? itens.filter((i) => i.status === v).length : itens.length}</small>
          </button>
        ))}
      </div>
      <div className="tabela superficie">
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Tipo</th>
              <th>Status</th>
              <th>Origem</th>
              {abrePedido && <th>Valor</th>}
              <th>Ônibus</th>
              <th>Quarto</th>
              <th>Check-in</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((i) => (
              <tr key={i.id}>
                <td>
                  {abrePedido ? (
                    <Link href={`/painel/financeiro/pedidos/${i.pedido_id}`} className="font-medium hover:text-cor">
                      {i.nome}
                    </Link>
                  ) : (
                    <span className="font-medium">{i.nome}</span>
                  )}
                  {i.menor && (
                    <span className={`ml-2 text-xs ${i.autorizacao ? "text-suave" : "text-atencao"}`}>
                      menor{i.autorizacao ? "" : " · sem autorização"}
                    </span>
                  )}
                  {i.telefone && <span className="block text-xs text-suave">{i.telefone}</span>}
                </td>
                <td>{i.tipo}</td>
                <td>
                  <Situacao s={i.status} />
                </td>
                <td className="text-suave">
                  {[ORIGEM[i.origem] ?? i.origem, i.forma && (FORMA[i.forma] ?? i.forma)].filter(Boolean).join(", ")}
                </td>
                {abrePedido && <td>{brl(i.valor_centavos)}</td>}
                <td>{i.onibus ?? "-"}</td>
                <td>{i.quarto ?? "-"}</td>
                <td>
                  {i.checkin_em
                    ? new Date(i.checkin_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })
                    : "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
