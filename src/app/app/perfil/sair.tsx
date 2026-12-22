"use client";

import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";

export function Sair() {
  const [saindo, setSaindo] = useState(false);
  async function sair() {
    setSaindo(true);
    await supabaseBrowser().auth.signOut();
    window.location.assign("/login");
  }
  return <button onClick={sair} disabled={saindo} className="py-2 text-sm text-red-700 disabled:opacity-60">Sair da conta</button>;
}
