import { Suspense } from "react";
import Link from "next/link";
import { Icone, type NomeIcone } from "@/components/icone";
import { Cabecalho, Carregando, type EspacoId } from "@/components/ui";
import { esperandoEquipe, alcanceEquipe } from "@/lib/app/equipe";
import { minhasIgrejas } from "@/lib/app/membro";
import { exigirLogin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Mais" };

export default function MaisPage() {
  return <Suspense fallback={<Carregando />}><Mais /></Suspense>;
}

async function Mais() {
  const u = await exigirLogin();
  const igrejas = await minhasIgrejas(u.pessoaId);
  const igreja = igrejas[0];
  const [equipe, esperando, { count: produtos }] = await Promise.all([
    alcanceEquipe(u), esperandoEquipe(u),
    supabaseAdmin().from("produtos").select("id", { count: "exact", head: true }).in("igreja_id", igrejas.map((i) => i.id)).eq("ativo", true),
  ]);
  const blocos: { href: string; nome: string; icone: NomeIcone; area: EspacoId }[] = [
    ...(produtos ? [{ href: "/app/loja", nome: "Loja", icone: "loja" as const, area: "loja" as const }] : []),
    { href: "/app/ministerios", nome: "Servir", icone: "servir", area: "ministerios" },
    { href: "/app/escola", nome: "Escola", icone: "escola", area: "escola" },
    { href: "/app/cuidado", nome: "Oração e conversa", icone: "cuidado", area: "eventos" },
    ...(igreja?.pix_chave ? [{ href: "/app/contribuir", nome: "Contribuir", icone: "contribuir" as const, area: "financeiro" as const }] : []),
    { href: "/app/familia", nome: "Família", icone: "familia", area: "pessoas" },
  ];
  const fora = [
    igreja?.endereco && { href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(igreja.endereco)}`, nome: igreja.endereco, icone: "local" as const },
    igreja?.youtube_url && { href: igreja.youtube_url, nome: "YouTube", icone: "assistir" as const },
    igreja?.instagram_url && { href: igreja.instagram_url, nome: "Instagram", icone: "instagram" as const },
  ].filter((x) => !!x);
  return (
    <>
      <Cabecalho titulo={igreja?.nome ?? "Igreja"} arte="igreja" />
      <div className="mosaico">
        {equipe.tem && (
          <Link href="/app/equipe" className="largo !min-h-[7.5rem]" data-espaco="igreja">
            <Icone nome="lider" cheio />
            <strong className="!text-[1.6rem]">Liderança</strong>
            {esperando > 0 && <span>{esperando === 1 ? "1 pedido esperando" : `${esperando} pedidos esperando`}</span>}
          </Link>
        )}
        {blocos.map((b) => (
          <Link key={b.href} href={b.href} data-espaco={b.area} className="!min-h-[7.5rem]">
            <Icone nome={b.icone} cheio />
            <strong className="!text-[1.25rem]">{b.nome}</strong>
          </Link>
        ))}
      </div>
      <div className="toques">
        <Link href="/app/perfil" className="toque">
          <span className="ladrilho"><Icone nome="perfil" cheio /></span>
          <div><strong>{u.nome}</strong><small>Perfil</small></div><Icone nome="ir" />
        </Link>
        {fora.map((f) => (
          <a key={f.href} href={f.href} target="_blank" rel="noreferrer" className="toque">
            <span className="ladrilho"><Icone nome={f.icone} cheio /></span>
            <div><strong>{f.nome}</strong></div><Icone nome="abrir" />
          </a>
        ))}
      </div>
    </>
  );
}
