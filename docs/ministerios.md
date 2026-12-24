# Ministérios (primeiro: Louvor)

Modelo genérico: qualquer ministério (louvor, mídia, recepção, kids…) usa as mesmas tabelas. O Louvor liga `usa_repertorio` e ganha banco de músicas e repertório.

## Tabelas (migração 20261221000201)
- `ministerios` (por igreja): limite de escalas/mês e dia de fechamento da escala.
- `ministerio_funcoes`: Ministro, Back vocal, Violão… com `vagas_padrao` por culto.
- `ministerio_membros`: funcao `lider | auxiliar | membro`, status `em_teste | ativo | afastado | saiu`. Liderança do ministério não usa `papel_igreja`; admin da igreja vê tudo.
- `membro_funcoes`: o que cada pessoa sabe fazer.
- `agenda_modelos` → `compromissos` (culto, ensaio, evento). `gerar_compromissos()` cria as ocorrências; ensaio gerado se liga ao próximo culto (`ensaio_para_id`). Compromisso pode apontar para um `eventos` (Power Camp).
- `escalas`: 1 função por pessoa por compromisso; status `pendente | confirmado | recusado`.
- `trocas`: escalado pede → substituto aceita → líder aprova (`aplicar_troca`).
- `indisponibilidades`: dias que a pessoa não pode (por ministério ou geral).
- `presencas_compromisso`: presença no ensaio.
- `musicas`, `musica_tons` (tom por ministro), `repertorio_itens`.

## Escala automática
`sugerir_escala(compromisso)` preenche só vagas vazias de compromisso em rascunho: quem tocou menos nos últimos 60 dias primeiro, pula indisponível, respeita o limite mensal e só pega membro `ativo`. A tela "Montar escala do mês" roda isso em todos os cultos do mês e pode já publicar.

## Lembretes (migração 20261221000202, depende da 20261221000102 de células/push)
Regras em `regras_lembrete` (igreja sobrescreve): escala publicada, confirmar 3 dias antes, lembrete 1 dia antes, ensaio 3h antes, repertório aprovado/pendente, vaga sem confirmação 48h antes (líder), recusa (líder), troca (substituto e líder), 2 faltas no ensaio (líder), prazo de indisponibilidade 5 dias antes do fechamento.

Cron: `GET /api/cron/ministerios` com `Authorization: Bearer CRON_SECRET` a cada 15 min, antes de `/api/cron/notificacoes` (que envia o push).

## Respostas da Vida e Paz (migração 20261224000201)
- Cultos fixos quinta e domingo 19h30. Ensaio não é fixo: marcado avulso (normalmente terça) e ligado ao próximo culto.
- Louvor: Ministro, Back vocal, Violão, Guitarra, Baixo, Teclado, Bateria, Som. Projeção fica no ministério **Mídia**.
- Escala hoje é semanal, mas dá pra montar por semana ou por mês ("Montar semana" / "Montar mês"). Quem monta (Priscila) entra como **auxiliar**.
- Flags por ministério, desligadas: `permite_troca` (troca entre membros) e `controla_presenca` (presença no ensaio + aviso de faltas).
- Sem período de teste: pessoa entra como `ativo`.
- Escala automática não coloca a mesma pessoa em dois ministérios no mesmo horário (`conflitos_horario`); na tela, o líder vê "(já no Mídia)" ao escalar.

## Telas
- `/app/escala`: início do músico (pendências, próximas escalas, meus ministérios)
- `/app/escala`: confirmar, recusar, pedir/aceitar troca
- `/app/disponibilidade`
- `/painel/ministerios`: um cartão por ministério (líderes, gente, confirmação do próximo compromisso) e criar ministério (`ministerios.editar`)
- `/painel/ministerios/pessoas`: todos os líderes e integrantes que a pessoa alcança, com filtros (liderança, em mais de um, no limite do mês, sem servir há 60 dias, sem resposta); `/pessoas/[pessoa]` é a ficha: papel, situação e funções em cada ministério, escalas e dias que não pode
- `/painel/ministerios/[id]`: central (números, próximos, liderança, tarefas); `/agenda` monta a escala; `/membros` líderes e integrantes; `/comunicados`, `/musicas`, `/configuracoes`
- Dados de gente saem sempre de `integrantesDe` (`src/lib/ministerios/integrantes.ts`); editar é `<IntegranteForm>` (`src/modulos/ministerios`), que serve também no app
- `/app/compromissos/[id]` (quem serve) e `/painel/ministerios/[id]/compromissos/[id]` (liderança): escala, trocas, repertório, presença do ensaio

## Culto único e Louvor completo (24/12)
Banco e regras prontos (migração `20261229000101`). No app, `src/app/app/compromissos` mostra função, resposta, roupa, ensaio, repertório e ordem do culto. No painel ainda falta a tela da ordem do culto e da cifra. Leitura em `src/lib/ministerios/culto.ts`, escrita em `src/modulos/ministerios/acoes-culto.ts`.
- **`cultos`**: um por igreja e horário. Todo compromisso de culto ou evento entra nele sozinho (`ligar_ao_culto`), mesmo que a equipe chegue antes. `remarcar_culto()` muda ou cancela pra todos e avisa os escalados. A agenda fixa não recria o que foi remarcado (`previsto_para`). Cancelar só o compromisso tira só aquele ministério.
- **Quem mexe**: horário e cancelamento, `ministerios.editar`. Paleta, roupa e ordem, também a liderança de quem serve no culto. Nota, a liderança da própria equipe.
- **Ordem do culto**: `culto_itens` guarda a duração; a hora sai da soma, na view `culto_ordem`. `copiar_ordem_culto()` começa a partir de outro culto.
- **Recusa com motivo**: `responderConvocacao` exige. O motivo vai no aviso do líder, e `substitutos_escala()` diz quem pode assumir.
- **Mês**: `agendaDoMes(ministerios, "2027-01")`.
- **Cifra**: `musicas.cifra` é texto com os acordes em cima da letra, no `tom_original`. `transporCifra` e `tomComCapotraste` (`src/lib/ministerios/cifra.ts`) rodam na tela. Cifra e letra têm direito autoral: conferir a licença da igreja antes de cadastrar.
- **Anexos** em `musica_anexos`, por link. Envio de arquivo ainda não existe.
- **Histórico**: view `musicas_uso` (última vez, semanas sem tocar, vezes no ano).
- **Ensaio**: `ensaio_respostas`, separado da escala. Pede confirmação 2 dias antes; quem disse que não vai não recebe o lembrete e a liderança fica sabendo.

## Dados fictícios
`supabase/seeds/ministerios_demo.sql` (roda no `supabase db reset` e pode ser colado no SQL editor; é idempotente):
Louvor com 15 pessoas, Mídia com 3, **Recepção como exemplo** da estrutura modelo, 12 músicas, 4 semanas de escala (2 publicadas, com confirmações e 1 recusa), repertório dos 2 próximos cultos e um ensaio na terça.
Tudo marcado: pessoas com id `de300000-…` e sobrenome "Teste", músicas com tag `demo`, Recepção com descrição "EXEMPLO FICTÍCIO".
Para apagar: `supabase/scripts/limpar_demo_ministerios.sql`.
