import { Suspense } from "react";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Icone, type NomeIcone } from "@/components/icone";
import { Cabecalho, Carregando } from "@/components/ui";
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
  const blocos: { href: string; nome: string; icone: NomeIcone }[] = [
    ...(produtos ? [{ href: "/app/loja", nome: "Loja", icone: "loja" as const }] : []),
    { href: "/app/ministerios", nome: "Servir", icone: "servir" },
    { href: "/app/escola", nome: "Escola", icone: "escola" },
    { href: "/app/cuidado", nome: "Oração e conversa", icone: "cuidado" },
    ...(igreja?.pix_chave ? [{ href: "/app/contribuir", nome: "Contribuir", icone: "contribuir" as const }] : []),
    { href: "/app/familia", nome: "Família", icone: "familia" },
  ];
  const fora = [
    igreja?.endereco && { href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(igreja.endereco)}`, nome: igreja.endereco, icone: "local" as const },
    igreja?.youtube_url && { href: igreja.youtube_url, nome: "YouTube", icone: "assistir" as const },
    igreja?.instagram_url && { href: igreja.instagram_url, nome: "Instagram", icone: "instagram" as const },
  ].filter((x) => !!x);
  return (
    <>
      <Cabecalho titulo={igreja?.nome ?? "Igreja"} />
      <div className="atalhos">
        {equipe.tem && (
          <Link href="/app/equipe" className="largo">
            <span className="cima"><Icone nome="lider" />{esperando > 0 && <b aria-hidden>{esperando}</b>}</span>
            <span>Liderança{esperando > 0 && <small>{esperando === 1 ? "1 pedido esperando" : `${esperando} pedidos esperando`}</small>}</span>
          </Link>
        )}
        {blocos.map((x) => <Link key={x.href} href={x.href}><Icone nome={x.icone} />{x.nome}</Link>)}
      </div>
      <div className="toques">
        <Link href="/app/perfil" className="toque">
          <Avatar nome={u.nome} />
          <div><strong>{u.nome}</strong><small>Perfil</small></div><Icone nome="ir" />
        </Link>
        {fora.map((f) => (
          <a key={f.href} href={f.href} target="_blank" rel="noreferrer" className="toque">
            <span className="ladrilho"><Icone nome={f.icone} /></span>
            <div><strong>{f.nome}</strong></div><Icone nome="abrir" />
          </a>
        ))}
      </div>
    </>
  );
}
