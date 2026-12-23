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
3. Número na visão geral (`NUMERO` em `src/app/painel/page.tsx`) e, se a área gera trabalho pra alguém, uma linha em `src/lib/pendencias.ts`: é a fila "Esperando você" e o número no menu.
4. Cor em `src/app/tema.css` (`[data-espaco=…]`), ícone em `ICONE_ESPACO` (`src/components/ui.tsx`) e `<Espaco area>` no layout da área.
5. Tabela nova: policy com `tem_permissao(igreja_id, '{area.acao}')`.

## Central do evento
- Evento é de criação livre: `cor`, `icone` (chaves em `src/lib/evento-visual.ts`), `alcance` (`igreja` ou `organizacao` = todas as igrejas) e `tem_inscricao` (sem ela somem ingresso, balcão e check-in).
- `/painel/eventos/[id]` é a central: números, formas de pagamento, quem falta pagar, próximos horários, tarefas, equipe e arquivos. As partes ficam nas abas (inscrições, programação, comunicados, quartos, transporte e refeições, balcão, check-in, editar).
- Evento anual: `repetir_evento` copia a estrutura pra nova data, em rascunho e sem inscrições.
- `tarefas` serve evento e ministério (`<ListaTarefas>`); atrasada entra nas pendências. `evento_equipe` é só contato, não dá permissão.
- Comunicado: `<Escrever>` e `<Historico>` (`src/modulos/comunicados`), que publicam por `publicarComunicado`.
- Linha marcada `so_equipe` (programação e informações) nunca aparece no app.

## Visual
Direção escolhida pelo Davi em 23/12/2026: painel neutro, tudo de um evento em uma tela só, com os lugares desenhados. O próximo passo é a programação de arrastar.

Regras, valem até o layout final:
- Nada separado por linha e nada de borda simples. Quem separa é espaço e bloco cinza claro no fundo branco.
- Sem texto explicando a tela. Se precisa explicar, a tela está errada.
- Botão é ícone. Texto só quando é dado (valor, quantidade) ou nome de seção.
- Preto é ação e escolha. Cor só aparece pra dizer de qual evento é (`--destaque`) ou que algo pede atenção (vermelho e amarelo).
- Letra pequena: 13px no corpo, 14px no título de bloco, 23px no título da tela, 30px ou mais só em número que importa.

Onde trocar:
- Painel: `src/app/painel/painel.css`. Cores, cantos e a escala de texto ficam no começo; as classes `text-*` das telas seguem de lá.
- App e páginas públicas: `src/app/tema.css` (uma cor por frente) e `globals.css`.
- Fonte: uma linha em `src/app/layout.tsx`.
- Ícones: mapa em `scripts/icones.mjs`, depois `node scripts/icones.mjs` (gera `src/components/icones.ts`).

Peças:
- `Acao` (`src/components/acao.tsx`): todo botão e link de ação. O `rotulo` é obrigatório: vira dica no mouse e nome pro leitor de tela.
- `AcaoSegura`: pro que não tem volta fácil ou avisa gente. O primeiro toque pergunta, o segundo faz.
- `Faixa`, `Abas`, `Cartao`, `Numeros`, `Tabela`, `Situacao` e `Vazio` em `src/components/ui.tsx` e `abas.tsx`.
- Bloco com título: `<section className="lado"><h2>`. O botão do canto é um `AcaoAbre` dentro de `lado-abre` ou uma `Acao` com `lado-ir`.
- `MenuLateral` (`src/components/painel/menu-lateral.tsx`): frentes com o que está parado, eventos abertos com o quanto das vagas já foi.
- `MapaDeLugares` (`src/modulos/eventos/mapa.tsx`): quartos em leque e ônibus. Em tela estreita, ou com mais quartos do que cabe no leque, vira grade.
- Busca geral (Ctrl K): `src/app/painel/busca.ts`, já filtrada por permissão.
