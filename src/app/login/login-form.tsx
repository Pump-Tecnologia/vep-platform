"use client";

import { Acao } from "@/components/acao";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";

const MOTIVOS: Record<string, string> = {
  "erro-servidor": "Seu e-mail e senha estão certos, mas o servidor não conseguiu ler seu cadastro. É configuração do sistema, não sua: avise o suporte.",
  link: "Esse link venceu ou foi aberto em outro navegador. Peça um código novo.",
};

/** Senha pra quem já tem; código no e-mail pra primeira vez e pra quem esqueceu a senha. */
export function LoginForm() {
  const motivo = MOTIVOS[useSearchParams().get("motivo") ?? ""];
  const [modo, setModo] = useState<"senha" | "email" | "codigo">("senha");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Navegação completa (não router.push): o servidor já lê o cookie novo.
  function entrou() {
    // ?volta=/app/celula leva a pessoa de volta pra onde ela estava (só caminhos internos)
    const volta = new URLSearchParams(window.location.search).get("volta");
    window.location.assign(volta && /^\/(?![/\\])/.test(volta) ? volta : "/entrar");
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    const auth = supabaseBrowser().auth;
    if (modo === "senha") {
      const { error } = await auth.signInWithPassword({ email, password: senha });
      if (!error) return entrou();
      setErro("E-mail ou senha inválidos.");
    } else if (modo === "email") {
      const { error } = await auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: `${location.origin}/entrar/retorno` } });
      if (!error) setModo("codigo");
      else setErro(error.status === 429 ? "Muitos códigos pedidos. Espere alguns minutos." : "Não deu pra enviar o código. Tente de novo.");
    } else {
      const { error } = await auth.verifyOtp({ email, token: codigo.replace(/\D/g, ""), type: "email" });
      if (!error) return entrou();
      setErro("Código errado ou vencido.");
    }
    setEnviando(false);
  }

  const trocar = (m: typeof modo) => { setModo(m); setErro(null); setCodigo(""); };
  const campo = "campo w-full";
  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      {modo === "codigo"
        ? <p className="flex items-center justify-between gap-3"><span className="min-w-0 truncate font-semibold">{email}</span><Acao type="button" onClick={() => trocar("email")} icone="editar" rotulo="Trocar e-mail" tom="suave" /></p>
        : <input className={campo} type="email" name="email" autoComplete="email" placeholder="E-mail" aria-label="E-mail" required value={email} onChange={(e) => setEmail(e.target.value)} />}
      {modo === "senha" && <input className={campo} type="password" name="senha" autoComplete="current-password" placeholder="Senha" aria-label="Senha" required value={senha} onChange={(e) => setSenha(e.target.value)} />}
      {modo === "codigo" && <input className={`${campo} text-center !text-3xl font-bold tracking-[0.3em]`} inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="000000" aria-label="Código do e-mail" required minLength={6} maxLength={10} value={codigo} onChange={(e) => setCodigo(e.target.value)} />}
      {motivo && !erro && modo === "senha" && <p className="rounded-lg bg-atencao-leve p-3 text-sm text-atencao">{motivo}</p>}
      {erro && <p role="alert" className="text-sm text-erro">{erro}</p>}
      <Acao disabled={enviando} icone={modo === "email" ? "enviar" : "entrar"} rotulo={modo === "email" ? "Receber código" : "Entrar"} className="acao-grande">{modo === "email" ? "Receber código" : undefined}</Acao>
      <button type="button" onClick={() => trocar(modo === "senha" ? "email" : "senha")} className="self-center p-2 font-semibold text-cor">{modo === "senha" ? "Primeira vez ou esqueci a senha" : "Entrar com senha"}</button>
    </form>
  );
}
