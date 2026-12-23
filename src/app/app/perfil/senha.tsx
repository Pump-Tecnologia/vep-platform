"use client";

import { Acao, AcaoAbre } from "@/components/acao";
import { useState } from "react";
import { campo } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/browser";

export function TrocarSenha() {
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    if (fd.get("nova") !== fd.get("repete")) return setAviso({ ok: false, texto: "As senhas não são iguais." });
    setSalvando(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password: String(fd.get("nova")) });
    setSalvando(false);
    if (error) {
      const texto = error.code === "same_password" ? "Essa já é a sua senha." : error.code === "reauthentication_needed" ? "Saia e entre de novo pra trocar a senha." : "Não deu pra trocar. Tente de novo.";
      return setAviso({ ok: false, texto });
    }
    form.reset();
    setAviso({ ok: true, texto: "Senha trocada." });
  }

  return (
    <details className="abre text-sm">
      <AcaoAbre icone="senha" rotulo="Trocar senha" />
      <form onSubmit={salvar} className="mt-3 flex flex-col gap-2">
        <input name="nova" type="password" required minLength={8} autoComplete="new-password" placeholder="Nova senha (8 ou mais)" aria-label="Nova senha" className={campo} />
        <input name="repete" type="password" required minLength={8} autoComplete="new-password" placeholder="Repita a senha" aria-label="Repita a senha" className={campo} />
        <Acao disabled={salvando} icone="salvar" rotulo="Salvar senha" />
        {aviso && <p role="status" className={aviso.ok ? "text-ok" : "text-erro"}>{aviso.texto}</p>}
      </form>
    </details>
  );
}
