"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { lerErro } from "@/app/loja/carrinho";
import { Acao } from "@/components/acao";
import { Icone, type NomeIcone } from "@/components/icone";
import { Situacao } from "@/components/ui";
import { brl } from "@/lib/format";
import { CATEGORIAS, disponivel, type Categoria, type ProdutoCatalogo, type VariacaoCatalogo } from "@/lib/loja/tipos";

const ICONE: Record<Categoria, NomeIcone> = { vestuario: "produtos", livro: "livro", acessorio: "acessorio", evento: "evento", outro: "entregar" };
const FORMAS = { PIX: { nome: "PIX", icone: "pix" }, CREDIT_CARD: { nome: "Cartão", icone: "cartao" }, BOLETO: { nome: "Boleto", icone: "boleto" } } as const;
type Forma = keyof typeof FORMAS;

const escutar = (f: () => void) => { window.addEventListener("app:sacola", f); return () => window.removeEventListener("app:sacola", f); };

/** Sacola guardada no aparelho: sair da tela não perde o que escolheu. */
function useSacola(igreja: string, produtos: ProdutoCatalogo[]) {
  const chave = `app:sacola:${igreja}`;
  const cru = useSyncExternalStore(escutar, () => localStorage.getItem(chave) ?? "{}", () => "{}");
  const qtds: Record<string, number> = JSON.parse(cru);
  const linhas = produtos.flatMap((p) => p.variacoes.filter((v) => qtds[v.id] && disponivel(p, v)).map((v) => ({ p, v, n: Math.min(qtds[v.id], v.estoque, 50) })));
  const gravar = (q: Record<string, number>) => { localStorage.setItem(chave, JSON.stringify(q)); window.dispatchEvent(new Event("app:sacola")); };
  return {
    linhas, itens: linhas.reduce((s, l) => s + l.n, 0), total: linhas.reduce((s, l) => s + l.n * l.v.valor_centavos, 0),
    qtd: (id: string) => linhas.find((l) => l.v.id === id)?.n ?? 0,
    por: (v: VariacaoCatalogo, n: number) => { const q = { ...qtds }; if (n > 0) q[v.id] = Math.min(n, v.estoque, 50); else delete q[v.id]; gravar(q); },
    limpar: () => gravar({}),
  };
}
type Sacola = ReturnType<typeof useSacola>;

const preco = (p: ProdutoCatalogo) => {
  const v = p.variacoes.map((x) => x.valor_centavos);
  const [min, max] = [Math.min(...v), Math.max(...v)];
  return min === max ? brl(min) : `${brl(min)} a ${brl(max)}`;
};

export function LojaApp({ igreja, produtos, aberta, eu }: { igreja: string; produtos: ProdutoCatalogo[]; aberta: boolean; eu: { nome: string; cpf: string; telefone: string; email: string | null } }) {
  const sacola = useSacola(igreja, produtos);
  const [categoria, setCategoria] = useState<Categoria | null>(null);
  const [aberto, setAberto] = useState<ProdutoCatalogo | "sacola" | null>(null);
  const categorias = [...new Set(produtos.map((p) => p.categoria))];
  return (
    <>
      {categorias.length > 1 && (
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          <button type="button" className="escolha" aria-pressed={!categoria} onClick={() => setCategoria(null)}>Tudo</button>
          {categorias.map((c) => <button key={c} type="button" className="escolha" aria-pressed={categoria === c} onClick={() => setCategoria(c)}>{CATEGORIAS[c]}</button>)}
        </div>
      )}
      <div className="vitrine">
        {produtos.filter((p) => !categoria || p.categoria === categoria).map((p) => {
          const n = p.variacoes.reduce((s, v) => s + sacola.qtd(v.id), 0);
          const acabou = !p.variacoes.some((v) => disponivel(p, v));
          return (
            <button key={p.id} type="button" onClick={() => setAberto(p)} style={acabou ? { opacity: 0.55 } : undefined}>
              <span className="foto"><Foto p={p} />{aberta && n > 0 && <b>{n}</b>}</span>
              <strong>{p.nome}</strong>
              <span>{acabou ? "Esgotado" : preco(p)}</span>
            </button>
          );
        })}
      </div>
      {aberta && sacola.itens > 0 && !aberto && (
        <div className="sacola-fixa"><Acao type="button" onClick={() => setAberto("sacola")} icone="sacola" rotulo={`Ver sacola, ${sacola.itens} ${sacola.itens === 1 ? "item" : "itens"}`} className="acao-grande">{brl(sacola.total)}</Acao></div>
      )}
      {aberto && (
        <Folha titulo={aberto === "sacola" ? "Sacola" : aberto.nome} fechar={() => setAberto(null)}>
          {aberto === "sacola" ? <Fechar igreja={igreja} sacola={sacola} eu={eu} /> : <Produto p={aberto} sacola={sacola} aberta={aberta} pronto={() => setAberto(null)} />}
        </Folha>
      )}
    </>
  );
}

function Foto({ p }: { p: ProdutoCatalogo }) {
  // eslint-disable-next-line @next/next/no-img-element
  return p.foto_url ? <img src={p.foto_url} alt="" loading="lazy" /> : <Icone nome={ICONE[p.categoria]} cheio className="" />;
}

function Folha({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="folha" aria-label={titulo} onClose={fechar} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl">{titulo}</h2>
        <Acao type="button" onClick={() => ref.current?.close()} icone="fechar" rotulo="Fechar" tom="suave" />
      </div>
      {children}
    </dialog>
  );
}

function Quantidade({ n, max, mudar, nome }: { n: number; max: number; mudar: (n: number) => void; nome: string }) {
  return (
    <span className="flex items-center gap-1">
      <Acao type="button" disabled={n <= 0} onClick={() => mudar(n - 1)} icone="menos" rotulo={`Menos ${nome}`} tom="suave" />
      <b className="w-9 text-center text-lg" aria-live="polite">{n}</b>
      <Acao type="button" disabled={n >= max} onClick={() => mudar(n + 1)} icone="mais" rotulo={`Mais ${nome}`} tom="suave" />
    </span>
  );
}

function Produto({ p, sacola, aberta, pronto }: { p: ProdutoCatalogo; sacola: Sacola; aberta: boolean; pronto: () => void }) {
  const livres = p.variacoes.filter((v) => disponivel(p, v));
  const [v, setV] = useState<VariacaoCatalogo | null>(livres.length === 1 ? livres[0] : null);
  const [n, setN] = useState(1);
  return (
    <>
      {p.foto_url && <span className="block overflow-hidden rounded-xl"><Foto p={p} /></span>}
      {p.descricao && <p className="text-suave">{p.descricao}</p>}
      {p.variacoes.length > 1 && (
        <div className="opcoes" role="group" aria-label="Opções">
          {p.variacoes.map((x) => <button key={x.id} type="button" className="escolha" disabled={!disponivel(p, x)} aria-pressed={v?.id === x.id} onClick={() => { setV(x); setN(1); }}>{x.nome}</button>)}
        </div>
      )}
      {!livres.length ? <Situacao s="neutro">Esgotado</Situacao> : aberta ? (
        <div className="flex items-center justify-between gap-3">
          <Quantidade n={n} max={Math.min(50, v ? v.estoque - sacola.qtd(v.id) : 1)} mudar={(x) => setN(Math.max(1, x))} nome={p.nome} />
          <Acao type="button" disabled={!v || v.estoque <= sacola.qtd(v.id)} onClick={() => { sacola.por(v!, sacola.qtd(v!.id) + n); pronto(); }} icone="sacola" rotulo="Pôr na sacola" className="acao-grande">{v ? brl(v.valor_centavos * n) : preco(p)}</Acao>
        </div>
      ) : (
        <p className="flex items-center justify-between text-lg"><strong>{v ? brl(v.valor_centavos) : preco(p)}</strong><span className="flex items-center gap-2 text-suave"><Icone nome="balcao" />No balcão da igreja</span></p>
      )}
    </>
  );
}

function Fechar({ igreja, sacola, eu }: { igreja: string; sacola: Sacola; eu: { nome: string; cpf: string; telefone: string; email: string | null } }) {
  const router = useRouter();
  const [forma, setForma] = useState<Forma>("PIX");
  const [cpf, setCpf] = useState(eu.cpf);
  const [telefone, setTelefone] = useState(eu.telefone);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function pagar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const res = await fetch("/api/loja/pedidos", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ igreja_slug: igreja, comprador: { nome: eu.nome, cpf, telefone, email: eu.email }, itens: sacola.linhas.map((l) => ({ variacao_id: l.v.id, quantidade: l.n })), forma }),
      });
      if (!res.ok) throw new Error(await lerErro(res));
      const { pedidoId } = await res.json();
      sacola.limpar();
      router.push(`/loja/pedido/${pedidoId}?app=1`);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não deu certo. Tente de novo.");
      setEnviando(false);
    }
  }

  if (!sacola.linhas.length) return <p className="py-6 text-center text-suave">Sacola vazia</p>;
  return (
    <form onSubmit={pagar} className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {sacola.linhas.map(({ p, v, n }) => (
          <li key={v.id} className="flex items-center justify-between gap-3">
            <span className="min-w-0"><strong className="block font-semibold">{p.nome}</strong><span className="text-suave">{p.variacoes.length > 1 && `${v.nome}, `}{brl(v.valor_centavos * n)}</span></span>
            <Quantidade n={n} max={Math.min(50, v.estoque)} mudar={(x) => sacola.por(v, x)} nome={p.nome} />
          </li>
        ))}
      </ul>
      {(!eu.cpf || !eu.telefone) && (
        <div className="grid grid-cols-2 gap-3">
          {!eu.cpf && <label className="rotulado">CPF<input required inputMode="numeric" className="campo" value={cpf} onChange={(e) => setCpf(e.target.value)} /></label>}
          {!eu.telefone && <label className="rotulado">WhatsApp<input required inputMode="tel" className="campo" value={telefone} onChange={(e) => setTelefone(e.target.value)} /></label>}
        </div>
      )}
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Forma de pagamento">
        {(Object.keys(FORMAS) as Forma[]).map((f) => (
          <button key={f} type="button" aria-pressed={f === forma} onClick={() => setForma(f)} className="escolha flex flex-col items-center gap-1"><Icone nome={FORMAS[f].icone} className="h-6 w-6" />{FORMAS[f].nome}</button>
        ))}
      </div>
      <p className="flex items-center gap-2 text-suave"><Icone nome="local" />Retirada na igreja</p>
      {erro && <p role="alert" className="rounded-lg bg-erro-leve p-3 text-erro">{erro}</p>}
      <Acao disabled={enviando} icone="confirmar" rotulo={`Pagar ${brl(sacola.total)}`} className="acao-grande !w-full">{brl(sacola.total)}</Acao>
    </form>
  );
}
