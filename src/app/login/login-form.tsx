"use client";

import { Acao } from "@/components/acao";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";

const MOTIVOS: Record<string, string> = {
  "sem-cadastro": "Seu e-mail e senha estão certos, mas essa conta ainda não está ligada ao cadastro da igreja. Peça para a secretaria te cadastrar.",
  "erro-servidor": "Seu e-mail e senha estão certos, mas o servidor não conseguiu ler seu cadastro. É configuração do sistema, não sua: avise o suporte.",
};

export function LoginForm() {
  const motivo = MOTIVOS[useSearchParams().get("motivo") ?? ""];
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
    // ?volta=/app/celula leva a pessoa de volta pra onde ela estava (só caminhos internos)
    const volta = new URLSearchParams(window.location.search).get("volta");
    // Navegação completa (não router.push + refresh): o refresh da /login cancelava a ida
    // pro painel e o botão ficava preso em "Entrando…". Assim o servidor já lê o cookie novo.
    window.location.assign(volta && /^\/(?![/\\])/.test(volta) ? volta : "/entrar");
  }

  const input = "campo w-full";
  return (
    <form onSubmit={entrar} className="flex flex-col gap-3">
      <input className={input} type="email" placeholder="E-mail" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className={input} type="password" placeholder="Senha" required value={senha} onChange={(e) => setSenha(e.target.value)} />
      {motivo && !erro && <p className="rounded-lg bg-atencao-leve p-3 text-sm text-atencao">{motivo}</p>}
      {erro && <p className="text-sm text-erro">{erro}</p>}
      <Acao disabled={enviando} icone="entrar" rotulo="Entrar" className="acao-grande" />
    </form>
  );
}
