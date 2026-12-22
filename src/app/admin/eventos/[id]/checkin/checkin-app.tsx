"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

interface Item {
  id: string;
  codigo: string;
  nome: string;
  cpf_final: string | null;
  tipo: string;
  status: "pendente" | "confirmada";
  onibus: string | null;
  quarto: string | null;
  menor: boolean;
  autorizacao: boolean;
  restricoes: string | null;
  checkin_em: string | null;
}

interface Autorizacao {
  responsavel_nome: string;
  parentesco: string;
  responsavel_cpf?: string;
}

interface Pendente {
  client_id: string;
  inscricao_id: string;
  ponto: string;
  feito_em: string;
  autorizacao?: Autorizacao;
}

interface Recusado {
  nome: string;
  motivo: string;
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function ler<T>(k: string, padrao: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : padrao;
  } catch {
    return padrao;
  }
}

/**
 * Check-in que funciona sem internet: a lista fica salva no aparelho,
 * cada check-in entra numa fila local e sobe quando a rede volta.
 */
export function CheckinApp({ eventoId, nome }: { eventoId: string; nome: string }) {
  const kRoster = `checkin:${eventoId}:roster`;
  const kFila = `checkin:${eventoId}:fila`;
  const kFeitos = `checkin:${eventoId}:feitos`;

  // Componente só roda no navegador (ver checkin-loader), então dá pra ler o aparelho direto
  const [salvo] = useState(() => ler<{ itens: Item[]; geradoEm: string | null }>(kRoster, { itens: [], geradoEm: null }));
  const [itens, setItens] = useState<Item[]>(salvo.itens);
  const [geradoEm, setGeradoEm] = useState<string | null>(salvo.geradoEm);
  const [fila, setFila] = useState<Pendente[]>(() => ler<Pendente[]>(kFila, []));
  const [feitos, setFeitos] = useState<Record<string, string>>(() => ler<Record<string, string>>(kFeitos, {})); // inscricao_id -> hora local
  const [online, setOnline] = useState(() => navigator.onLine);
  const [busca, setBusca] = useState("");
  const [selecionado, setSelecionado] = useState<Item | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [camera, setCamera] = useState(false);
  const [recusados, setRecusados] = useState<Recusado[]>([]);
  const video = useRef<HTMLVideoElement>(null);

  const baixarLista = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/eventos/${eventoId}/roster`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { itens: Item[]; geradoEm: string };
      setItens(data.itens);
      setGeradoEm(data.geradoEm);
      localStorage.setItem(kRoster, JSON.stringify(data));
    } catch {
      /* offline: segue com a lista salva */
    }
  }, [eventoId, kRoster]);

  const sincronizar = useCallback(async () => {
    const atual = ler<Pendente[]>(kFila, []);
    if (!atual.length || !navigator.onLine) return;
    try {
      const res = await fetch(`/api/admin/eventos/${eventoId}/checkins`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkins: atual.slice(0, 500) }),
      });
      if (!res.ok) return;
      const { resultados } = (await res.json()) as { resultados: { client_id: string; status: string; motivo?: string }[] };
      const enviados = new Set(resultados.map((r) => r.client_id));
      // Servidor recusou (cancelada, pendente, menor sem autorização): desfaz no aparelho e avisa
      const bloqueados = resultados.filter((r) => r.status === "bloqueado" || r.status === "invalido");
      if (bloqueados.length) {
        const lista = ler<{ itens: Item[] }>(kRoster, { itens: [] }).itens;
        const feitosAtuais = ler<Record<string, string>>(kFeitos, {});
        const novos: Recusado[] = [];
        for (const b of bloqueados) {
          const p = atual.find((x) => x.client_id === b.client_id);
          if (!p) continue;
          delete feitosAtuais[p.inscricao_id];
          novos.push({ nome: lista.find((i) => i.id === p.inscricao_id)?.nome ?? "Inscrição", motivo: b.motivo ?? "Não encontrada" });
        }
        localStorage.setItem(kFeitos, JSON.stringify(feitosAtuais));
        setFeitos(feitosAtuais);
        setRecusados((r) => [...novos, ...r]);
      }
      const resto = ler<Pendente[]>(kFila, []).filter((p) => !enviados.has(p.client_id));
      localStorage.setItem(kFila, JSON.stringify(resto));
      setFila(resto);
    } catch {
      /* tenta de novo no próximo ciclo */
    }
  }, [eventoId, kFila, kRoster, kFeitos]);

  useEffect(() => {
    const primeira = setTimeout(baixarLista, 0);
    const s = setInterval(sincronizar, 5000);
    const l = setInterval(baixarLista, 60000);
    const on = () => {
      setOnline(true);
      sincronizar();
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      clearTimeout(primeira);
      clearInterval(s);
      clearInterval(l);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [baixarLista, sincronizar]);

  const jaEntrou = (i: Item) => feitos[i.id] ?? i.checkin_em;

  function confirmar(i: Item, autorizacao?: Autorizacao) {
    const p: Pendente = {
      client_id: crypto.randomUUID(),
      inscricao_id: i.id,
      ponto: "chegada",
      feito_em: new Date().toISOString(),
      ...(autorizacao && { autorizacao }),
    };
    const novaFila = [...ler<Pendente[]>(kFila, []), p];
    localStorage.setItem(kFila, JSON.stringify(novaFila));
    setFila(novaFila);
    const novosFeitos = { ...feitos, [i.id]: p.feito_em };
    localStorage.setItem(kFeitos, JSON.stringify(novosFeitos));
    setFeitos(novosFeitos);
    setSelecionado(null);
    setBusca("");
    setAviso(`${i.nome} entrou ✓`);
    if (navigator.vibrate) navigator.vibrate(80);
    setTimeout(() => setAviso(null), 2500);
    sincronizar();
  }

  // Leitor de QR
  useEffect(() => {
    if (!camera || !video.current) return;
    let parar: (() => void) | undefined;
    let ultimo = "";
    (async () => {
      const { default: QrScanner } = await import("qr-scanner");
      const scanner = new QrScanner(
        video.current!,
        (r) => {
          if (r.data === ultimo) return;
          ultimo = r.data;
          setTimeout(() => (ultimo = ""), 3000);
          const achado = itens.find((i) => i.codigo === r.data.trim());
          if (achado) setSelecionado(achado);
          else setAviso("QR não encontrado na lista deste evento");
        },
        { preferredCamera: "environment", highlightScanRegion: true, maxScansPerSecond: 5 },
      );
      await scanner.start();
      parar = () => {
        scanner.stop();
        scanner.destroy();
      };
    })().catch(() => {
      setAviso("Não consegui abrir a câmera. Use a busca por nome.");
      setCamera(false);
    });
    return () => parar?.();
  }, [camera, itens]);

  const resultados = useMemo(() => {
    const q = semAcento(busca.trim());
    if (q.length < 2) return [];
    const dig = busca.replace(/\D/g, "");
    return itens
      .filter((i) => semAcento(i.nome).includes(q) || (dig.length >= 3 && (i.cpf_final ?? "").includes(dig)))
      .slice(0, 30);
  }, [busca, itens]);

  const confirmados = itens.filter((i) => i.status === "confirmada");
  const presentes = confirmados.filter((i) => jaEntrou(i)).length;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <div>
        <Link href={`/admin/eventos/${eventoId}`} className="text-sm text-slate-500">
          ← Painel
        </Link>
        <h1 className="text-2xl font-semibold">Check-in · {nome}</h1>
        <p className="text-sm text-slate-600">
          {presentes} de {confirmados.length} presentes ·{" "}
          <span className={online ? "text-emerald-700" : "text-amber-700"}>{online ? "online" : "offline"}</span>
          {fila.length > 0 && ` · ${fila.length} aguardando envio`}
          {geradoEm && ` · lista de ${hora(geradoEm)}`}
        </p>
      </div>

      {aviso && <p className="rounded-lg bg-slate-900 p-3 text-center font-semibold text-white">{aviso}</p>}
      {recusados.length > 0 && (
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          <p className="font-semibold">Check-in recusado pelo sistema:</p>
          {recusados.map((r, k) => (
            <p key={k}>
              {r.nome}: {r.motivo}
            </p>
          ))}
          <button className="mt-1 underline" onClick={() => setRecusados([])}>
            ok
          </button>
        </div>
      )}

      <button
        onClick={() => setCamera((c) => !c)}
        className="rounded-xl bg-slate-900 py-4 text-lg font-semibold text-white"
      >
        {camera ? "Fechar câmera" : "Ler QR code"}
      </button>
      {camera && <video ref={video} className="aspect-square w-full rounded-xl bg-black object-cover" muted playsInline />}

      <input
        className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-lg"
        placeholder="Buscar por nome ou final do CPF"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />
      {resultados.length > 0 && (
        <ul className="flex flex-col divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {resultados.map((i) => (
            <li key={i.id}>
              <button className="flex w-full items-center justify-between p-3 text-left" onClick={() => setSelecionado(i)}>
                <span>
                  <span className="block font-medium">{i.nome}</span>
                  <span className="text-xs text-slate-500">
                    {i.tipo}
                    {i.cpf_final && ` · CPF final ${i.cpf_final}`}
                  </span>
                </span>
                <span className="text-sm">{jaEntrou(i) ? "✓ entrou" : i.status === "pendente" ? "pendente" : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selecionado && (
        <Detalhe item={selecionado} entrouEm={jaEntrou(selecionado)} onConfirmar={confirmar} onFechar={() => setSelecionado(null)} />
      )}
    </div>
  );
}

function Detalhe({
  item,
  entrouEm,
  onConfirmar,
  onFechar,
}: {
  item: Item;
  entrouEm: string | null;
  onConfirmar: (i: Item, autorizacao?: Autorizacao) => void;
  onFechar: () => void;
}) {
  const [aut, setAut] = useState<Autorizacao>({ responsavel_nome: "", parentesco: "", responsavel_cpf: "" });
  const autOk = aut.responsavel_nome.trim().length >= 3 && aut.parentesco.trim().length >= 2;
  const pendente = item.status !== "confirmada";
  const faltaAutorizacao = item.menor && !item.autorizacao;
  const cor = pendente ? "border-red-500 bg-red-50" : entrouEm ? "border-amber-500 bg-amber-50" : "border-emerald-500 bg-emerald-50";

  return (
    <div className="fixed inset-0 z-10 flex items-end bg-black/40 p-4 sm:items-center" onClick={onFechar}>
      <div className={`mx-auto flex w-full max-w-md flex-col gap-3 rounded-2xl border-4 bg-white p-5 ${cor}`} onClick={(e) => e.stopPropagation()}>
        <p className="text-2xl font-semibold">{item.nome}</p>
        <p className="text-slate-600">
          {item.tipo}
          {item.onibus && ` · ${item.onibus}`}
          {item.quarto && ` · ${item.quarto}`}
        </p>
        {item.restricoes && <p className="text-sm">Restrições: {item.restricoes}</p>}
        {pendente && <p className="font-semibold text-red-700">Pagamento pendente. Encaminhar para o balcão.</p>}
        {!pendente && entrouEm && <p className="font-semibold text-amber-800">Já fez check-in às {hora(entrouEm)}.</p>}
        {!pendente && !entrouEm && faltaAutorizacao && (
          <div className="flex flex-col gap-2 rounded-lg bg-amber-100 p-3 text-sm text-amber-900">
            <p>Menor sem autorização no sistema. Registre o responsável que assinou/está presente:</p>
            <input
              className="rounded border border-amber-300 bg-white px-2 py-1.5"
              placeholder="Nome do responsável"
              value={aut.responsavel_nome}
              onChange={(e) => setAut({ ...aut, responsavel_nome: e.target.value })}
            />
            <input
              className="rounded border border-amber-300 bg-white px-2 py-1.5"
              placeholder="Parentesco (mãe, pai, tio…)"
              value={aut.parentesco}
              onChange={(e) => setAut({ ...aut, parentesco: e.target.value })}
            />
            <input
              className="rounded border border-amber-300 bg-white px-2 py-1.5"
              placeholder="CPF do responsável (opcional)"
              inputMode="numeric"
              value={aut.responsavel_cpf}
              onChange={(e) => setAut({ ...aut, responsavel_cpf: e.target.value })}
            />
          </div>
        )}
        <div className="flex gap-2">
          <button onClick={onFechar} className="flex-1 rounded-xl border border-slate-300 py-3 font-semibold">
            Fechar
          </button>
          {!pendente && !entrouEm && (
            <button
              disabled={faltaAutorizacao && !autOk}
              onClick={() => onConfirmar(item, faltaAutorizacao ? { ...aut, responsavel_cpf: aut.responsavel_cpf || undefined } : undefined)}
              className="flex-1 rounded-xl bg-emerald-600 py-3 font-semibold text-white disabled:opacity-40"
            >
              Confirmar entrada
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
