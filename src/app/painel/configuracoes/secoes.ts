import type { Aba } from "@/components/abas";
import type { NomeIcone } from "@/components/icone";
import { igrejasCom, type Permissao, type Permissoes } from "@/lib/permissoes";

const base = "/painel/configuracoes";

/** Abas de configuração que a pessoa pode abrir, na ordem. */
export const SECOES_CONFIG = (p: Permissoes): Aba[] =>
  (
    [
      ["config.acessos", "acessos", "Acessos"],
      ["config.acessos", "perfis", "Perfis"],
      ["config.igrejas", "igrejas", "Igrejas"],
      ["config.lembretes", "lembretes", "Lembretes"],
    ] as [Permissao, NomeIcone, string][]
  )
    .filter(([q]) => igrejasCom(p, q).length)
    .map(([, rota, nome]) => ({ href: `${base}/${rota}`, nome, icone: rota }));
