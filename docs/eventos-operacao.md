# Operação dos eventos

Migração: `supabase/migrations/20261223000101_operacao_eventos.sql`.

## Pedido (tela `/painel/financeiro/pedidos/[id]`)

| Ação | API | Papel |
| --- | --- | --- |
| Baixa manual (dinheiro, maquininha, PIX direto, isento; parcial ou total) | `POST /api/painel/pedidos/[id]/baixa` | financeiro, secretaria, vendedor |
| Nova cobrança Asaas do saldo (cancela as anteriores, estende a reserva) | `POST /api/painel/pedidos/[id]/cobranca` | financeiro, secretaria, vendedor |
| Cancelar pedido inteiro ou inscrições escolhidas (+ reembolso opcional) | `POST /api/painel/pedidos/[id]/cancelar` | financeiro, secretaria (reembolso só financeiro) |
| Reembolso (Asaas primeiro, depois devolução em mãos) | `POST /api/painel/pedidos/[id]/reembolsar` | financeiro |
| Transferir vaga para outra pessoa (mesmo tipo de ingresso, QR novo) | `POST /api/painel/inscricoes/[id]/transferir` | secretaria |

O comprador também gera novo PIX/boleto/cartão pela página do pedido (`POST /api/pedidos/[id]/cobranca`, até 5 por dia).

Tudo fica em `historico_pedido`. Saldo = `pedido_saldo()`: valor − (pago − reembolsado).
Cancelar parte de um pedido recalcula o valor; num pedido pago a diferença vira crédito até reembolsar.

## Reserva e expiração

- Reserva da vaga: PIX/cartão 48h, boleto 6 dias (`prazoReserva`).
- `POST /api/cron/eventos` (Bearer `CRON_SECRET`, a cada 15 min no n8n): expira pedidos online vencidos, apaga na Asaas as cobranças canceladas aqui (eventos e loja) e agenda os lembretes de WhatsApp.
- Pagamento que chega depois de expirar reativa as inscrições. Se a pessoa já tem outra inscrição, ou o pedido foi cancelado pela equipe, o pedido ganha `requer_atencao` e aparece no painel do evento.
- Estorno feito direto no painel da Asaas também é registrado (webhook `PAYMENT_REFUNDED` / `PAYMENT_PARTIALLY_REFUNDED`).

## WhatsApp (só recuperação de pagamento)

O app agenda; o n8n envia pelo provedor que for escolhido.

1. n8n chama `POST /api/integracoes/whatsapp/fila?limite=50` com `Authorization: Bearer WHATSAPP_FILA_TOKEN` e recebe `{ mensagens: [{ id, telefone, modelo, texto }] }` (texto pronto, telefone com 55).
2. Depois de enviar: `POST /api/integracoes/whatsapp/fila/{id}` com `{ "status": "enviado" }` ou `{ "status": "falhou", "erro": "..." }` (até 3 tentativas, 30 min entre elas).

Régua padrão (tabela `regua_pagamento`, por igreja): lembrete 2h depois do pedido e último aviso 12h antes de expirar, só entre 8h e 21h. Pagou ou cancelou: as mensagens pendentes são canceladas. Textos em `src/lib/whatsapp.ts`.

## Quartos (tela `/painel/eventos/[id]/quartos`, aparece se o evento tem hospedagem)

- Cadastro: nome, capacidade, sexo (ou misto/família), bloco, "reservado equipe".
- Distribuição automática (`POST .../quartos/distribuir`, `aplicar: false` simula): família (mesmo pedido com sexos diferentes ou com menor) vai junta para quarto misto; o resto vai para quarto do mesmo sexo, quem veio no mesmo pedido fica junto, e as idades parecidas ficam próximas. Quem já tem quarto não muda.
- Ajuste manual: `PATCH .../quartos/alocacoes`. Capacidade e sexo são garantidos no banco (trigger), mesmo com duas pessoas mexendo ao mesmo tempo.

### Barraca ou quarto (migração `20270101000101`)

- `eventos.alojamentos` diz o que o evento oferece (vale só com `tem_hospedagem`). Com as duas opções, a pessoa escolhe na inscrição (`participantes[].alojamento`).
- `quartos.tipo` separa quarto de barraca. Quem escolheu um não é colocado no outro. Sem barraca cadastrada, a pessoa leva a dela e não aparece como "sem lugar" na distribuição.
- Preço diferente por alojamento: criar um tipo de ingresso pra cada.

## Antes da compra e quem comprou

- `antesDeComprar(slug)` (`src/lib/app/eventos.ts`): lotes com preço e situação (sem quantas vagas restam: o app não mostra), alojamento, cidades de saída, cronograma e infos. Não traz quantidade de ônibus nem de quartos.
- `evento_informacoes.tipo = 'util'`: infos úteis, além de o que levar, regras, contatos e arquivos.
- `quemComprou()` (`src/lib/evento-compras.ts`): comprou, falta pagar ou não comprou, sem valores. Líder vê a célula dele, supervisão as dela, `eventos.ver` a igreja. Pra própria pessoa, `eventosDoApp()` já traz os ingressos.

## Evento sem data (migração `20270101000201`)

- `eventos.inicio` e `fim` podem ficar vazios, sempre os dois juntos. O evento pode ser publicado e vender assim; a data aparece no app quando for preenchida no painel.
- Sem data: fica no fim da lista do app, não entra na agenda nem no Modo Evento e não gera lembrete. Só vira passado quando a equipe encerra.
- Cronograma e horário de ônibus pedem a data antes. Pra tirar a data de um evento, apague o cronograma primeiro.
- A idade (tipo de ingresso, menor) conta no dia da inscrição enquanto não houver data.

## Check-in

- O servidor recusa (`bloqueado`) inscrição cancelada, pagamento pendente e menor sem autorização; o celular desfaz e mostra o motivo.
- Menor sem autorização online: a equipe registra o responsável na hora (nome, parentesco, CPF opcional) e fica `autorizacoes_menor.origem = 'presencial'`.
- Autorização online é marcada como conferida no check-in.
- Lista e export mostram o quarto.

## Palpites a confirmar com a equipe

- Prazos de reserva (48h / 6 dias) e horários da régua de WhatsApp.
- Regras dos quartos (família junta, separação por sexo, faixa etária).
- Política de reembolso (hoje é decisão livre do financeiro, sem prazo/multa).
- Transferência de vaga liberada (hoje só a secretaria faz).

## Power Camp com dados fictícios

Enquanto a equipe não manda os dados reais, o evento roda com dados de teste:

- `supabase/scripts/power-camp-ficticio.sql`: cria o Power Camp 2027 em **rascunho** (fora do site público) com tipos, 3 lotes, preços, 2 ônibus + 1 van, 26 quartos (blocos A masculino, B feminino, C famílias e 2 de equipe) e 117 inscrições em 78 pedidos: pagos, sinal parcial, pendentes, expirado, cancelado, famílias e menores com e sem autorização. Ninguém tem quarto, pra testar a distribuição.
- `supabase/scripts/power-camp-planilha-ficticia.xlsx`: 14 linhas pra testar o importador (tem 1 duplicada de propósito, menor e linhas sem valor pago).
- `supabase/scripts/remover-power-camp-ficticio.sql`: apaga inscritos, pedidos e pessoas fictícias e mantém o evento pra ser editado com os dados reais.

Pessoas fictícias têm id `f1c7f1c7-…` e telefone com DDD 00 (não existe), então nenhuma mensagem de WhatsApp chega em gente de verdade.

Em produção (igreja com id aleatório), use `scripts/sql-producao.sh`: gera o `producao-dev.sql` (migrações) e o `dados-ficticios-producao.sql` (fictícios de células, Power Camp, loja e ministérios). Pra apagar tudo de teste: `supabase/scripts/remover-dados-ficticios.sql`. Os arquivos de `supabase/scripts/` não rodam no `db reset`.
