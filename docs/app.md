# App dos membros (`/app`)

PWA: a mesma aplicação, instalada pelo navegador. Gestão pesada fica no `/painel`.

## Onde fica cada coisa
- **Barra**: Início, Agenda, Eventos, Célula, Mais (`src/components/app/barra.tsx`).
- **Leituras**: `src/lib/app/`. `membro.ts` (igrejas, filhos), `eventos.ts` (ingressos, programação), `agenda.ts` (tudo que tem data), `equipe.ts` (liderança), `conta.ts` (login).
- **Ações**: `src/modulos/app/acoes.ts` (da própria pessoa) e `src/modulos/equipe/acoes.ts` (de quem lidera).
- **Visual**: fundo creme, bloco branco, preto pra ação e a cor forte só do evento (`--destaque`, vem do cadastro dele). Cores, cantos e tamanho de letra em `src/app/tema.css`, peças comuns em `globals.css`, peças do app em `src/app/app/app.css` (página pública que usa alguma importa o arquivo).
- **Peças do app**: `.numerao` (o número que importa agora), `.pilula` (o que falta fazer, a primeira é `.preta`), `.agenda-item` (linha sem caixa), `.cartaz` e `.ingresso` (do branco pra cor do evento), `.dias` (o dia é o título), `.atalhos` (Mais e Liderança), `.toque` (linha de lista). Título de seção é letra grande e leve, nunca negrito.

## Regras
- `src/lib/app/equipe.ts` decide o que cada um conduz. A lista da tela e a permissão da ação saem do mesmo lugar: mudou um, mudou o outro.
- Líder de célula: quem supervisiona a célula troca. Trazer gente de célula que a pessoa não cuida é recusado. A célula nunca fica sem líder.
- Rede pede `celulas.editar`, turma pede `escola.editar`, ministério pede liderança dele ou `ministerios.editar`.
- Pedido de oração, conversa, batismo e visita: só `pessoas.cuidar` (perfil Pastoral) e acesso total leem. O líder da célula lê se a pessoa marcou "Meu líder também vê". O conteúdo nunca vai na notificação.
- Item `so_equipe` da programação nunca sai de `programaDoEvento`.
- Loja: comprar só com `lojas.venda_online` ligado. Desligado, a vitrine aparece sem sacola.

## Modo Evento
O app inteiro vira um evento por vez. Regra no banco (`modo_evento_de`), lida por `modoEvento()` em `src/lib/app/eventos.ts`; entrar e sair é `definirModoEvento` em `src/modulos/app/acoes.ts`.
- Entra sozinho 24h antes do início, só pra quem tem o próprio ingresso confirmado. Pai ou comprador que não vai pode entrar tocando.
- Quem sai não é puxado de volta. Entrar num evento tira do outro. Acaba com o fim do evento.
- `evento_momento`: 15 min antes de cada item da programação (menos refeição). `evento_mudanca`: horário ou local novo, ou item apagado, quando falta menos de 24h. Item `so_equipe` avisa só quem está em `evento_equipe`.
- Mudança espera 3 min depois da última edição: corrigir duas vezes vira um aviso, desfazer não avisa.
- `notificacoes.expira_em`: depois disso não vira push, só fica no sino.
- O cron `/api/cron/notificacoes` precisa rodar a cada 5 min. A cada 15, o aviso pode sair em cima da hora.
- As telas ainda não usam o modo: esperam o visual do app.

## Conta
1. Senha pra quem já tem; código por e-mail pra primeira vez.
2. E-mail igual ao do cadastro liga sozinho, só com e-mail provado por código ou link, e nunca pra quem tem acesso ao painel.
3. Sem cadastro: `/bem-vindo`. Se telefone e primeiro nome batem com alguém, vira pedido "Conta nova" e a secretaria junta com um toque.

No Supabase: SMTP próprio, `{{ .Token }}` nos e-mails de Magic Link e Confirm signup, e `/entrar/retorno` nas URLs de redirecionamento.

## Sem internet
`public/sw.js` guarda as telas do app já abertas e responde com a guardada quando a rede falha ou passa de 4 s. A tela do evento é uma só de propósito: abriu uma vez, ingresso e programação funcionam sem sinal. Sair da conta apaga tudo do aparelho.

## Exemplos
`supabase/scripts/app-ficticio.sql` cria avisos e pedidos de exemplo; `remover-dados-ficticios.sql` apaga.
