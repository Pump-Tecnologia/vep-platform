import { Suspense } from "react";
import type { Aba } from "@/components/abas";
import { Faixa, FaixaVazia } from "@/components/ui";
import { ministerioDoPainel } from "@/lib/ministerios/acesso";

export default function MinisterioLayout({ children, params }: LayoutProps<"/painel/ministerios/[id]">) {
  return (
    <>
      <Suspense fallback={<FaixaVazia />}><Topo params={params} /></Suspense>
      <div className="miolo">{children}</div>
    </>
  );
}

async function Topo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { m, edita } = await ministerioDoPainel(id);
  const base = `/painel/ministerios/${id}`;
  const abas = [
    { href: base, nome: "Central", icone: "central", exata: true },
    { href: `${base}/membros`, nome: "Líderes e integrantes", icone: "membros" },
    { href: `${base}/agenda`, nome: "Agenda e escalas", icone: "agenda" },
    m.usa_repertorio && { href: `${base}/musicas`, nome: "Músicas", icone: "musicas" },
    edita && { href: `${base}/comunicados`, nome: "Comunicados", icone: "comunicados" },
    edita && { href: `${base}/configuracoes`, nome: "Ajustes", icone: "config" },
  ].filter(Boolean) as Aba[];
  return <Faixa titulo={m.nome} voltar="/painel/ministerios" arte={m.usa_repertorio ? "musicas" : "ministerios"} abas={abas} />;
}
