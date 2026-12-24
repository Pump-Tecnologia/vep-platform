# App dos membros (`/app`)

PWA: a mesma aplicação, instalada pelo navegador. Gestão pesada fica no `/painel`.

## Onde fica cada coisa
- **Barra**: Início, Eventos, Ingressos (QR), Célula, Mais (`src/components/app/barra.tsx`). A Agenda mora em Mais.
- **Telas aprovadas**: o app segue as imagens aprovadas pelo Davi (capa banhada na cor, cores vivas, no máximo uma ação no topo). Ajuste pedido em detalhe muda só o detalhe; mudança de tela passa por imagem antes.
- **Leituras**: `src/lib/app/`. `membro.ts` (igrejas, filhos), `eventos.ts` (ingressos, programação), `agenda.ts` (tudo que tem data), `equipe.ts` (liderança), `conta.ts` (login).
- **Ações**: `src/modulos/app/acoes.ts` (da própria pessoa) e `src/modulos/equipe/acoes.ts` (de quem lidera).
- **Visual**: fundo branco, bloco cinza neutro, preto pra ação. Cor viva e imagem só em quem tem identidade: evento, rede (e as células dela) e escola. Ministério é neutro, com ícone tirado do nome (`src/lib/ministerios/icone.ts`). Cores, cantos e tamanho de letra em `src/app/tema.css`, peças comuns em `globals.css`, peças do app em `src/app/app/app.css` (página pública que usa alguma importa o arquivo).
- **Identidade**: `cor` e `capa_url` em `eventos`, `estruturas` (só a rede do topo) e `escolas`, editadas no painel com `CampoIdentidade` (`src/modulos/identidade`). A imagem é reduzida no navegador e vai pro bucket público `identidade`. As cores possíveis ficam em `CORES_EVENTO`. A arte do evento já traz o nome: a tela não repete.
- **Peças do app**: `Capa` e `Capinha` (branco, imagem, cor), `Dia` (folha de calendário, o único jeito de mostrar data), `Atalhos` (ícone, nome e um complemento só quando diz algo novo), `Responder` (sim ou não, com motivo obrigatório no não), `Folha` (o que sobe de baixo), `.toque` (linha de lista), `.preto` (bloco principal neutro), `.ficha` (meia tela).
- **Não entra**: linha ou borda separando, dias restantes, anel de progresso, vagas restantes, rótulo repetindo o valor ("Pagamento pago"), frase grande óbvia. No evento também não: equipe, número de quarto ou ônibus, distância e pregador.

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
- No app, o Início vira só o evento: ingresso, o que está acontecendo e os atalhos.

## Conta
1. Senha pra quem já tem; código por e-mail pra primeira vez.
2. E-mail igual ao do cadastro liga sozinho, só com e-mail provado por código ou link, e nunca pra quem tem acesso ao painel.
3. Sem cadastro: `/bem-vindo`. Se telefone e primeiro nome batem com alguém, vira pedido "Conta nova" e a secretaria junta com um toque.

No Supabase: SMTP próprio, `{{ .Token }}` nos e-mails de Magic Link e Confirm signup, e `/entrar/retorno` nas URLs de redirecionamento.

## Sem internet
`public/sw.js` guarda as telas do app já abertas e responde com a guardada quando a rede falha ou passa de 4 s. A tela do evento é uma só de propósito: abriu uma vez, ingresso e programação funcionam sem sinal. Sair da conta apaga tudo do aparelho.

## Exemplos
`supabase/scripts/app-ficticio.sql` cria avisos e pedidos de exemplo; `remover-dados-ficticios.sql` apaga.
