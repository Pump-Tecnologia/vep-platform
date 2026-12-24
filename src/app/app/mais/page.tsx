import { Suspense } from "react";
import Link from "next/link";
import { Atalhos, type AtalhoApp } from "@/components/app/capa";
import { Avatar } from "@/components/avatar";
import { Icone } from "@/components/icone";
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
  const atalhos: AtalhoApp[] = [
    ...(produtos ? [{ href: "/app/loja", nome: "Loja", icone: "loja" as const }] : []),
    { href: "/app/agenda", nome: "Agenda", icone: "agenda" },
    { href: "/app/ministerios", nome: "Ministérios", icone: "servir" },
    { href: "/app/escola", nome: "Escolas", icone: "escola" },
    { href: "/app/cuidado", nome: "Oração e conversa", icone: "cuidado" },
    ...(igreja?.pix_chave ? [{ href: "/app/contribuir", nome: "Contribuir", icone: "contribuir" as const }] : []),
    { href: "/app/familia", nome: "Família", icone: "familia" },
    ...(igreja?.endereco ? [{ href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(igreja.endereco)}`, nome: "Como chegar", icone: "local" as const, externo: true }] : []),
    ...(igreja?.youtube_url ? [{ href: igreja.youtube_url, nome: "YouTube", icone: "assistir" as const, externo: true }] : []),
    ...(igreja?.instagram_url ? [{ href: igreja.instagram_url, nome: "Instagram", icone: "instagram" as const, externo: true }] : []),
  ];
  return (
    <>
      <Cabecalho titulo={igreja?.nome ?? "Igreja"} />
      <Link href="/app/perfil" className="toque">
        <Avatar nome={u.nome} />
        <div><strong>{u.nome}</strong><small>Perfil</small></div><Icone nome="ir" />
      </Link>
      {equipe.tem && (
        <Link href="/app/equipe" className="toque preta">
          <span className="ladrilho"><Icone nome="lider" cheio /></span>
          <div><strong>Liderança</strong></div>
          {esperando > 0 && <b className="quanto" aria-label={esperando === 1 ? "1 pedido esperando" : `${esperando} pedidos esperando`}>{esperando}</b>}
          <Icone nome="ir" />
        </Link>
      )}
      <Atalhos itens={atalhos} />
    </>
  );
}
