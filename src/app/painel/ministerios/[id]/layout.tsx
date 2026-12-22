import { Suspense } from "react";
import { Abas } from "@/components/abas";
import { Cabecalho } from "@/components/ui";
import { ministerioDoPainel } from "@/lib/ministerios/acesso";

export default function MinisterioLayout({ children, params }: LayoutProps<"/painel/ministerios/[id]">) {
  return (
    <>
      <Suspense fallback={<div className="h-20" />}><Topo params={params} /></Suspense>
      {children}
    </>
  );
}

async function Topo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { m, edita } = await ministerioDoPainel(id);
  const base = `/painel/ministerios/${id}`;
  const abas = [
    { href: base, nome: "Agenda e escalas", exata: true },
    edita && { href: `${base}/membros`, nome: "Membros" },
    m.usa_repertorio && { href: `${base}/musicas`, nome: "Músicas" },
    edita && { href: `${base}/configuracoes`, nome: "Configuração" },
  ].filter(Boolean) as { href: string; nome: string; exata?: boolean }[];
  return (
    <>
      <Cabecalho titulo={m.nome} voltar="/painel/ministerios" />
      <Abas abas={abas} />
    </>
  );
}
