# Painel, app e permissões

## Onde cada coisa mora
- `/painel/*`: gestão. Menu em `src/components/painel/menu.ts`. O seletor de igreja do topo só filtra listas, não dá permissão.
- `/app/*`: o que a pessoa faz por ela mesma (relatório da célula, confirmar escala, chamada da turma que ensina).
- Telas iguais nos dois lados ficam em `src/modulos/*` e recebem `ambiente: "app" | "painel"`.
- Os endereços antigos (`/admin`, `/celulas`, `/ministerios`, `/escola`) redirecionam (`next.config.ts`).

## Permissões
- Uma permissão é `area.acao` (ex.: `eventos.vender`). O catálogo é `src/lib/permissoes.ts`: dele saem o menu, a tela de perfis e as checagens.
- **Perfil** (`perfis`): conjunto de permissões, por organização. Vêm prontos: Administrador, Secretaria, Financeiro, Vendedor e Check-in.
- **Acesso** (`acessos`): pessoa + perfil + igreja. Sem igreja = todas.
- **Automático**: responsável de rede/supervisão vê a rede dele; líder e auxiliar de ministério, o ministério deles. Não precisa de perfil.
- Ninguém dá acesso maior que o próprio (`src/lib/acessos.ts`). Só o administrador geral mexe em perfis, cria igreja e dá acesso em todas. O banco não deixa a organização ficar sem administrador geral.
- O menu só esconde. Quem barra é cada página (`exigirPermissao`), API (`exigirPermissaoApi`) e action. O RLS usa as mesmas permissões (`tem_permissao`).
- `papeis` ficou só como histórico; nada lê mais essa tabela.

## Criar uma área nova
1. Acrescente em `AREAS` (`src/lib/permissoes.ts`) e no menu.
2. Páginas em `src/app/painel/<area>`, com `exigirArea` ou `exigirPermissao`.
3. Resumo em `RESUMOS` (`src/app/painel/page.tsx`).
4. Tabela nova: policy com `tem_permissao(igreja_id, '{area.acao}')`.
