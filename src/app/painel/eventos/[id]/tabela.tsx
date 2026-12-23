"use client";

import { useMemo, useState } from "react";
import { brl } from "@/lib/format";
import Link from "next/link";
import type { ItemRoster } from "@/lib/roster";

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const COR: Record<ItemRoster["status"], string> = {
  confirmada: "bg-emerald-100 text-emerald-800",
  pendente: "bg-amber-100 text-amber-800",
  cancelada: "bg-slate-100 text-slate-500",
};

export function TabelaInscricoes({ itens, abrePedido }: { itens: ItemRoster[]; abrePedido: boolean }) {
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
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5"
          placeholder="Buscar por nome, telefone ou final do CPF"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <select
          className="rounded-lg border border-slate-300 bg-white px-3 py-2.5"
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
        >
          <option value="">Todos os status</option>
          <option value="confirmada">Confirmados</option>
          <option value="pendente">Pendentes</option>
          <option value="cancelada">Cancelados</option>
        </select>
      </div>
      <p className="text-sm text-slate-500">{filtrados.length} inscrição(ões)</p>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="p-3">Nome</th>
              <th className="p-3">Tipo</th>
              <th className="p-3">Status</th>
              <th className="p-3">Origem</th>
              {abrePedido && <th className="p-3">Valor</th>}
              <th className="p-3">Ônibus</th>
              <th className="p-3">Quarto</th>
              <th className="p-3">Check-in</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((i) => (
              <tr key={i.id} className="border-b border-slate-100 last:border-0">
                <td className="p-3">
                  {abrePedido ? (
                    <Link href={`/painel/financeiro/pedidos/${i.pedido_id}`} className="font-medium underline-offset-2 hover:underline">
                      {i.nome}
                    </Link>
                  ) : (
                    <span className="font-medium">{i.nome}</span>
                  )}
                  {i.menor && (
                    <span className={`ml-2 text-xs ${i.autorizacao ? "text-slate-500" : "text-amber-700"}`}>
                      menor{i.autorizacao ? "" : " · sem autorização"}
                    </span>
                  )}
                  {i.telefone && <span className="block text-xs text-slate-500">{i.telefone}</span>}
                </td>
                <td className="p-3">{i.tipo}</td>
                <td className="p-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COR[i.status]}`}>{i.status}</span>
                </td>
                <td className="p-3 text-slate-600">
                  {i.origem}
                  {i.forma ? ` · ${i.forma}` : ""}
                </td>
                {abrePedido && <td className="p-3">{brl(i.valor_centavos)}</td>}
                <td className="p-3">{i.onibus ?? "-"}</td>
                <td className="p-3">{i.quarto ?? "-"}</td>
                <td className="p-3">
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
