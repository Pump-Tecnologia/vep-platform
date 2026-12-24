# Módulo de Células

## Modelo
- `estruturas`: árvore acima da célula (rede > supervisão > ...). `nivel` é texto livre, então G12, setor/área etc. cabem sem migração. O `responsavel_id` de um nó enxerga todas as células abaixo dele.
- `celulas`: dia/horário fixos, fuso, endereço (mapa usa lat/long), célula-mãe (multiplicação).
- `celula_participantes`: histórico com `desde/ate`; uma participação ativa por pessoa. Funções: líder, líder em treinamento, anfitrião, membro, frequentador.
- `estudos`: estudo da semana da igreja (ou de uma rede). Vinculado sozinho aos encontros da semana.
- `encontros`: gerados automaticamente 21 dias à frente. Guardam o relatório (presença nominal, visitantes, decisões, oferta declarada, observações).
- `acompanhamentos`: visitante (ou quem pediu pra participar pela busca pública) cai aqui com responsável (líder) e prazo de 24h. Membro de outra célula que visita conta presença, mas não vira frequentador nem consolidação.
- Célula tem `sexo` (solteiros e kids separam por sexo) e faixa etária; redes são por faixa etária.
- `trilha_etapas` / `pessoa_trilha`: trilha de crescimento configurável (Encontro com Deus > Discipulado GUI por módulos/livros > Escola de células > Escola de pastores ou outro ministério). Detalhes virão do material da igreja.
- Escola: `escola_niveis` (Escola 1 e 2, ~1 ano cada, custo só do livro, fora do app) > `escola_turmas` (professor titular + auxiliares) > `escola_aulas`, matrícula e aprovação por frequência mínima (`encerrar_turma`). Escola não é pré-requisito pra líder em treinamento.

## Lembretes (push)
`gerar_lembretes_celulas()` roda a cada 5 min via `/api/cron/notificacoes` (Bearer `CRON_SECRET`) e depois envia o push das vencidas.
Regras na tabela `regras_lembrete` (igreja sobrescreve a padrão, sem deploy):

| Código | Quando | Para |
|---|---|---|
| estudo_publicado | quando o pastor publica | líderes das células alcançadas |
| celula_estudo | 2 dias antes | líder e líder em treinamento |
| celula_convite | 1 dia antes | líder e líder em treinamento |
| celula_checklist | 3h antes | líder e líder em treinamento |
| relatorio_lider | 12h após o fim sem relatório | líder |
| relatorio_supervisor | 48h após o fim sem relatório, e só se o anterior também atrasou | supervisor da célula |
| visitante_contato | ao registrar visitante | líder |
| faltas_seguidas | 2 faltas seguidas (ajustável) | líder |
| faltas_supervisor | 3 faltas seguidas (ajustável) | supervisor da célula |
| celebracoes_semana | segunda, 9h | líder |
| aniversario_semana | 1 dia antes, 9h | líder |

Agendar o cron: n8n (HTTP Request a cada 5 min) ou cron da hospedagem. Push no iPhone exige o app adicionado à Tela de Início.

## Telas
- `/app/celula`: minhas células, relatórios pendentes, pessoas pra acompanhar, botão de ativar push.
- `/app/celula/[id]` (líder) e `/painel/celulas/[id]` (gestão): indicadores de 8 semanas, próximos encontros (confirmar anfitrião, cancelar), histórico, pessoas com atalho de WhatsApp.
- `/app/celula/relatorio/[encontro]`: relatório em 1 minuto (toque em quem veio, visitantes, decisões, oferta).
- `/app/celula/acompanhamentos`: visitantes e interessados para contatar.
- `/painel/celulas/estudos`: pastor/secretaria publica o estudo da semana (todas as células ou uma rede) e os líderes recebem push. `/celulas/estudos/[id]` mostra o estudo.
- `/painel/celulas/nova`: pastor de rede/supervisor/secretaria cria célula dentro de uma rede; se o líder já era de outra célula, registra como multiplicação.
- Na célula: adicionar/remover pessoas (membro, frequentador, anfitrião, líder em treinamento).
- `/encontrar-celula` (pública): filtro por rede, sexo, idade e bairro/cidade; "Quero participar" avisa o líder.

## Decidido com a igreja (20/12)
Hierarquia rede > supervisão > célula; encontro semanal sem pausa de feriado; pastor sobe o estudo e o app avisa; todos os lembretes ligados; relatório com os campos atuais; oferta só registrada; escola sem Asaas por enquanto; células nascem dentro das redes.

## Pendente (aguarda material da visão da igreja)
Roteiro exato do encontro, módulos do Discipulado GUI, pontos de saúde do líder em treinamento (no lugar de regra de multiplicação), aulas e frequência mínima da escola, discipulado (agendado por disponibilidade), painel do supervisor e cadastro de redes.

## 2ª parte (22/12, com conteúdo FICTÍCIO até chegar o material da igreja)
- **Discipulado GUI**: `discipulados` (discipulador > discípulo, módulo atual) e `discipulado_encontros` (agendado ou realizado, sem agenda fixa). `concluir_modulo()` grava na trilha e avança pro próximo módulo. Tela `/app/celula/discipulado`.
- **Saúde do líder em treinamento**: `saude_criterios` por igreja (auto: presença na célula, pessoas geradas, trilha, frequência na escola, relatórios em dia; manual: notas 0-10 do supervisor) com meta e peso. `saude_detalhe(pessoa)` e view `saude_lideres_treinamento` (índice 0-100). Telas `/painel/celulas` (supervisão) e `/painel/celulas/saude/[pessoa]`.
- **Escola**: `gerar_aulas(turma)` monta o calendário; chamada e matrícula em `/painel/escola/turma/[id]` e `/app/escola/turma/[id]` (professor); frequência sobre aulas dadas e aprovação sobre o total; aprovado conclui a etapa da trilha com o mesmo livro.
- **Lembretes novos**: discipulado agendado (véspera), discipulado parado (21 dias sem encontro e nada agendado), aula amanhã (alunos + professores), 2+ faltas na escola (aluno + coordenador). O cron `/api/cron/notificacoes` roda células, discipulado e escola.
- **Seed fictício** `supabase/seeds/celulas.sql`: 6 redes, 12 supervisões, 24 células, ~360 pessoas com 8 semanas de histórico, trilha (Encontro, GUI 1-4, Escola 1 e 2, Pastores), turma da Escola 1, critérios de saúde. Tudo marcado com "[teste]"/"(teste)"; limpeza no fim do arquivo.

## Cuidado, supervisão e termômetro (24/12)
Banco e regras prontos (migração `20261228000101`). As telas ainda não usam: esperam o visual novo. Leitura em `src/lib/celulas/cuidado.ts`, escrita em `src/modulos/celulas/acoes.ts`.
- **Números da igreja** em `celulas_parametros` (faltas, metas, cores). Sem linha valem os padrões de `parametros_celulas()`.
- **Relatório**: `externo` = a célula foi junto a um evento; conta como reunião feita, mas não gera falta nem entra na média. `decididos` diz quem se converteu e põe a pessoa na fila do líder. Reenviar corrige sem perder os visitantes.
- **Oração** fica em `encontro_oracoes`, separada das observações: só quem escreveu, líder, supervisão da rede e quem tem `pessoas.cuidar`. Secretaria não lê.
- **Faltosos**: view `celula_faltosos`, contada pela última presença. Um aviso por sumiço, não um por semana.
- **Visitante**: `acompanhamentos.situacao` (aguardando, contactado, retornou, integrado, perdido) é calculada. Retornou sai da presença; integrado, de virar membro. `status` continua sendo a fila de trabalho.
- **Celebrações**: `celebracoes_celula()` junta aniversário, anos de célula e etapa da trilha.
- **Visita do supervisor**: `supervisao_visitas`, com plano de ação e prazo. O líder não lê.
- **Termômetro**: view `celulas_termometro`, 4 sinais em 8 semanas (presença 70%, relatórios 75%, visitante em 30 dias, líder em treinamento). 3 ou 4 verde, 2 amarelo, 0 ou 1 vermelho, sem reunião fica sem cor.
- **Comparativo**: `comparar_celulas(ids, 'rede' | 'regiao' | 'dia')`. O servidor passa só as células que a pessoa enxerga.
- Cancelar encontro exige motivo, no app e no painel. O integrante marca "Eu vou" (`encontro_confirmacoes`) e o líder vê quem confirmou.
- Célula nova não pede nome: o banco dá o da rede com o próximo número.

## Escola
Escola, módulo, turma, provas e progressão: ver `docs/escola.md`.

## Nome da célula e o que o integrante vê (migração `20270101000101`)
- O nome é a rede mais a versão: Continuadores 1.0, 2.0. `criarCelula` sem nome já dá a próxima versão. A versão conta a rede inteira, com as supervisões, e a de célula encerrada não volta.
- `celulas.versao` preenchida = o nome é do banco: trocar o nome da rede renomeia todas, e trocar a célula de rede dá a próxima versão de lá. Vazia = nome livre.
- `numerarRede` põe uma rede antiga no padrão: quem já se chama "X 3.0" mantém o 3, as outras entram depois, da mais antiga pra mais nova.
- `minhaCelula()` (`src/lib/celulas/minha.ts`) devolve só a célula e a rede da pessoa. `estudoVisivel()` barra estudo de outra rede. A busca pública `/encontrar-celula` continua aberta pra visitante.
