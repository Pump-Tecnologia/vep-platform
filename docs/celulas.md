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
`gerar_lembretes_celulas()` roda a cada 15 min via `/api/cron/notificacoes` (Bearer `CRON_SECRET`) e depois envia o push das vencidas.
Regras na tabela `regras_lembrete` (igreja sobrescreve a padrão, sem deploy):

| Código | Quando | Para |
|---|---|---|
| estudo_publicado | quando o pastor publica | líderes das células alcançadas |
| celula_estudo | 2 dias antes | líder e líder em treinamento |
| celula_convite | 1 dia antes | líder e líder em treinamento |
| celula_checklist | 3h antes | líder e líder em treinamento |
| relatorio_lider | 12h após o fim sem relatório | líder |
| relatorio_supervisor | 48h após o fim sem relatório | responsável da estrutura |
| visitante_contato | ao registrar visitante | líder |
| faltas_seguidas | faltou nos 2 últimos encontros | líder |
| aniversario_semana | 1 dia antes, 9h | líder |

Agendar o cron: n8n (HTTP Request a cada 15 min) ou cron da hospedagem. Push no iPhone exige o app adicionado à Tela de Início.

## Telas
- `/celulas`: minhas células, relatórios pendentes, pessoas pra acompanhar, botão de ativar push.
- `/celulas/[id]`: indicadores de 8 semanas, próximos encontros (confirmar anfitrião, cancelar), histórico, pessoas com atalho de WhatsApp.
- `/celulas/relatorio/[encontro]`: relatório em 1 minuto (toque em quem veio, visitantes, decisões, oferta).
- `/celulas/acompanhamentos`: visitantes e interessados para contatar.
- `/celulas/estudos`: pastor/secretaria publica o estudo da semana (todas as células ou uma rede) e os líderes recebem push. `/celulas/estudos/[id]` mostra o estudo.
- `/celulas/nova`: pastor de rede/supervisor/secretaria cria célula dentro de uma rede; se o líder já era de outra célula, registra como multiplicação.
- Na célula: adicionar/remover pessoas (membro, frequentador, anfitrião, líder em treinamento).
- `/encontrar-celula` (pública): filtro por rede, sexo, idade e bairro/cidade; "Quero participar" avisa o líder.

## Decidido com a igreja (20/12)
Hierarquia rede > supervisão > célula; encontro semanal sem pausa de feriado; pastor sobe o estudo e o app avisa; todos os lembretes ligados; relatório com os campos atuais; oferta só registrada; escola sem Asaas por enquanto; células nascem dentro das redes.

## Pendente (aguarda material da visão da igreja)
Roteiro exato do encontro, módulos do Discipulado GUI, pontos de saúde do líder em treinamento (no lugar de regra de multiplicação), aulas e frequência mínima da escola, discipulado (agendado por disponibilidade), painel do supervisor e cadastro de redes.
