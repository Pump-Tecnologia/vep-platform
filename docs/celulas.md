# Módulo de Células

## Modelo
- `estruturas`: árvore acima da célula (rede > supervisão > ...). `nivel` é texto livre, então G12, setor/área etc. cabem sem migração. O `responsavel_id` de um nó enxerga todas as células abaixo dele.
- `celulas`: dia/horário fixos, fuso, endereço (mapa usa lat/long), célula-mãe (multiplicação).
- `celula_participantes`: histórico com `desde/ate`; uma participação ativa por pessoa. Funções: líder, líder em treinamento, anfitrião, membro, frequentador.
- `estudos`: estudo da semana da igreja (ou de uma rede). Vinculado sozinho aos encontros da semana.
- `encontros`: gerados automaticamente 21 dias à frente. Guardam o relatório (presença nominal, visitantes, decisões, oferta declarada, observações).
- `acompanhamentos`: visitante cai aqui com responsável (líder) e prazo de 24h.
- Escola: `escola_niveis` > `escola_turmas` > `escola_aulas`, matrícula (pode apontar para um `pedido` Asaas) e aprovação por frequência mínima (`encerrar_turma`).

## Lembretes (push)
`gerar_lembretes_celulas()` roda a cada 15 min via `/api/cron/notificacoes` (Bearer `CRON_SECRET`) e depois envia o push das vencidas.
Regras na tabela `regras_lembrete` (igreja sobrescreve a padrão, sem deploy):

| Código | Quando | Para |
|---|---|---|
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
- `/celulas/acompanhamentos`: visitantes para contatar.

## Pendente de definição com a igreja
Hierarquia exata, regras/textos dos lembretes, campos do relatório, oferta (só registro ou PIX Asaas), trilha de consolidação, critério de multiplicação, níveis da escola. Telas de cadastro (células, estruturas, estudos) e painel do supervisor vêm depois das respostas.
