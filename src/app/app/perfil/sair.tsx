"use client";

import { Acao } from "@/components/acao";
import { limparAparelho } from "@/components/app/offline";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";

export function Sair() {
  const [saindo, setSaindo] = useState(false);
  async function sair() {
    setSaindo(true);
    await limparAparelho().catch(() => {});
    await supabaseBrowser().auth.signOut();
    window.location.assign("/login");
  }
  return <Acao onClick={sair} disabled={saindo} icone="sair" rotulo="Sair da conta" tom="perigo" />;
}
