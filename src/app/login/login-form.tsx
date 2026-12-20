"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email, password: senha });
    if (error) {
      setErro("E-mail ou senha inválidos.");
      setEnviando(false);
      return;
    }
    // ?volta=/celulas leva o líder de volta pra área dele (só caminhos internos)
    const volta = new URLSearchParams(window.location.search).get("volta");
    router.push(volta && /^\/(?!\/)/.test(volta) ? volta : "/admin");
    router.refresh();
  }

  const input = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base";
  return (
    <form onSubmit={entrar} className="flex flex-col gap-3">
      <input className={input} type="email" placeholder="E-mail" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className={input} type="password" placeholder="Senha" required value={senha} onChange={(e) => setSenha(e.target.value)} />
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      <button disabled={enviando} className="rounded-lg bg-slate-900 py-3 font-semibold text-white disabled:opacity-60">
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
