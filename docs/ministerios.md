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

## Telas
- `/ministerios`: início do músico (pendências, próximas escalas, meus ministérios)
- `/ministerios/minha-escala`: confirmar, recusar, pedir/aceitar troca
- `/ministerios/disponibilidade`
- `/ministerios/[id]`: agenda + montar mês (liderança)
- `/ministerios/[id]/membros`, `/configuracoes`, `/musicas`
- `/ministerios/compromissos/[id]`: escala, trocas, repertório, presença do ensaio
