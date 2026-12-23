"use client";

import { Acao } from "@/components/acao";
import { Icone } from "@/components/icone";
import { useState } from "react";
import Papa from "papaparse";
import { brl } from "@/lib/format";

const CAMPOS = [
  { chave: "nome", rotulo: "Nome *", dicas: ["nome", "participante", "inscrito", "name"] },
  { chave: "cpf", rotulo: "CPF", dicas: ["cpf", "documento"] },
  { chave: "telefone", rotulo: "Telefone", dicas: ["telefone", "celular", "whatsapp", "fone", "contato"] },
  { chave: "data_nascimento", rotulo: "Nascimento", dicas: ["nascimento", "data nasc", "nasc", "aniversario"] },
  { chave: "sexo", rotulo: "Sexo", dicas: ["sexo", "genero"] },
  { chave: "tipo", rotulo: "Tipo de ingresso", dicas: ["tipo", "ingresso", "categoria"] },
  { chave: "lote", rotulo: "Lote", dicas: ["lote"] },
  { chave: "onibus", rotulo: "Ônibus", dicas: ["onibus", "transporte", "busao", "cidade"] },
  { chave: "valor_pago", rotulo: "Valor pago", dicas: ["valor", "pago", "pagamento", "total"] },
  { chave: "forma", rotulo: "Forma de pagamento", dicas: ["forma", "meio", "pix"] },
  { chave: "responsavel_nome", rotulo: "Responsável (menor)", dicas: ["responsavel", "pai", "mae"] },
  { chave: "responsavel_telefone", rotulo: "Tel. responsável", dicas: ["tel responsavel", "telefone responsavel"] },
  { chave: "observacao", rotulo: "Observação", dicas: ["obs", "observacao", "nota"] },
] as const;

type Chave = (typeof CAMPOS)[number]["chave"];

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function celula(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) {
    const d = String(v.getUTCDate()).padStart(2, "0");
    const m = String(v.getUTCMonth() + 1).padStart(2, "0");
    return `${d}/${m}/${v.getUTCFullYear()}`;
  }
  return String(v).trim();
}

interface Resultado {
  simulado: boolean;
  total: number;
  ok: number;
  pagos: number;
  duplicados: number;
  erros: number;
  linhas: { linha: number; nome: string; status: string; pago: boolean; valor_centavos: number; tipo?: string; avisos: string[]; erro?: string }[];
}

export function Importador({ eventoId }: { eventoId: string }) {
  const [cabecalho, setCabecalho] = useState<string[]>([]);
  const [dados, setDados] = useState<string[][]>([]);
  const [mapa, setMapa] = useState<Partial<Record<Chave, number>>>({});
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function lerArquivo(f: File) {
    setErro(null);
    setResultado(null);
    let linhas: string[][];
    try {
      if (/\.xlsx$/i.test(f.name)) {
        const { readSheet } = await import("read-excel-file/browser");
        linhas = (await readSheet(f)).map((r) => r.map(celula));
      } else {
        const texto = await f.text();
        linhas = Papa.parse<string[]>(texto, { skipEmptyLines: true }).data.map((r) => r.map(celula));
      }
    } catch {
      setErro("Não consegui ler o arquivo. Use .xlsx ou .csv.");
      return;
    }
    linhas = linhas.filter((r) => r.some((c) => c));
    if (linhas.length < 2) return setErro("A planilha precisa de uma linha de títulos e pelo menos uma venda.");
    const cab = linhas[0];
    // Sugestão automática de mapeamento pelos títulos
    const auto: Partial<Record<Chave, number>> = {};
    const usados = new Set<number>();
    for (const c of CAMPOS) {
      const idx = cab.findIndex((h, i) => !usados.has(i) && c.dicas.some((d) => norm(h) === d || norm(h).includes(d)));
      if (idx >= 0) {
        auto[c.chave] = idx;
        usados.add(idx);
      }
    }
    setCabecalho(cab);
    setDados(linhas.slice(1));
    setMapa(auto);
  }

  async function enviar(simular: boolean) {
    if (mapa.nome == null) return setErro("Escolha qual coluna é o Nome.");
    setOcupado(true);
    setErro(null);
    const linhas = dados
      .map((r) => Object.fromEntries(CAMPOS.map((c) => [c.chave, mapa[c.chave] != null ? r[mapa[c.chave]!] || null : null])))
      .filter((l) => l.nome);
    try {
      const res = await fetch(`/api/painel/eventos/${eventoId}/importar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ linhas, simular }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Falha na importação");
      setResultado(data);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col items-center gap-3 rounded-xl superficie p-10 text-center">
        <Icone nome="importar" className="h-10 w-10 text-cor" />
        <span className="font-medium">Planilha .xlsx ou .csv</span>
        <input type="file" className="sr-only" accept=".xlsx,.csv,text/csv" onChange={(e) => e.target.files?.[0] && lerArquivo(e.target.files[0])} />
      </label>

      {cabecalho.length > 0 && (
        <section className="flex flex-col gap-3 rounded-xl superficie p-4">
          <h2 className="font-semibold">{dados.length} linhas</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {CAMPOS.map((c) => (
              <label key={c.chave} className="flex items-center justify-between gap-2 text-sm">
                <span>{c.rotulo}</span>
                <select
                  className="campo w-1/2"
                  value={mapa[c.chave] ?? ""}
                  onChange={(e) => {
                    setResultado(null);
                    setMapa({ ...mapa, [c.chave]: e.target.value === "" ? undefined : Number(e.target.value) });
                  }}
                >
                  <option value="">(não tem)</option>
                  {cabecalho.map((h, i) => (
                    <option key={i} value={i}>
                      {h || `Coluna ${i + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <Acao disabled={ocupado} onClick={() => enviar(true)} icone="todos" rotulo="Validar" tom="suave" />
            {resultado?.simulado && resultado.ok > 0 && (
              <Acao disabled={ocupado} onClick={() => enviar(false)} icone="importar" rotulo={`Importar ${resultado.ok} vendas`}>{resultado.ok}</Acao>
            )}
          </div>
        </section>
      )}

      {erro && <p className="rounded-lg bg-erro-leve p-3 text-erro">{erro}</p>}

      {resultado && (
        <section className="flex flex-col gap-3">
          <p className={`rounded-lg p-3 ${resultado.simulado ? "bg-cor-leve" : "bg-ok-leve text-ok"}`}>
            {resultado.simulado ? "Validação" : "Importado"}: {resultado.ok} ok ({resultado.pagos} pagos), {resultado.duplicados} duplicado(s),{" "}
            {resultado.erros} erro(s).
          </p>
          <div className="tabela superficie">
            <table>
              <thead>
                <tr>
                  <th className="p-2">#</th>
                  <th className="p-2">Nome</th>
                  <th className="p-2">Tipo</th>
                  <th className="p-2">Valor</th>
                  <th className="p-2">Situação</th>
                  <th className="p-2">Avisos</th>
                </tr>
              </thead>
              <tbody>
                {resultado.linhas.map((l) => (
                  <tr key={l.linha} className="align-top">
                    <td className="p-2 text-suave">{l.linha}</td>
                    <td className="p-2">{l.nome}</td>
                    <td className="p-2">{l.tipo ?? "-"}</td>
                    <td className="p-2">{brl(l.valor_centavos)}</td>
                    <td className={`p-2 ${l.status === "erro" ? "text-erro" : l.status === "duplicado" ? "text-suave" : ""}`}>
                      {l.status === "ok" ? (l.pago ? "pago" : "pendente") : `${l.status}: ${l.erro}`}
                    </td>
                    <td className="p-2 text-xs text-atencao">{l.avisos.join(" · ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
