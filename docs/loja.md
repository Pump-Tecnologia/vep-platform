# Loja

Venda de itens da igreja (camisetas, livros, acessórios, itens de evento) usando o mesmo
`pedidos` / `itens_pedido` / `pagamentos` dos eventos. Uma loja por igreja, operada por quem tem as permissões da área Loja.

**Hoje: venda só no balcão (PDV).** A venda online (catálogo + checkout Asaas) está pronta, mas fica desligada por igreja em `lojas.venda_online` (padrão `false`). Desligada, `/loja/[igreja]` dá 404 e a API recusa.

## Telas
| Rota | Quem | O quê |
|---|---|---|
| `/loja/[igreja-slug]` | público | catálogo, carrinho e checkout (PIX, cartão à vista, boleto) |
| `/loja/pedido/[id]` | público | status do pagamento; quando pago, QR + código de retirada |
| `/painel/loja/[igreja]` | vendedor | produtos/estoque, atalhos, nº de pedidos a retirar |
| `/painel/loja/[igreja]/produtos/novo`, `/produtos/[id]` | vendedor | cadastro com variações (tamanho/cor) e estoque, vínculo opcional com evento |
| `/painel/loja/[igreja]/pdv` | vendedor | venda no balcão: dinheiro (com troco), maquininha (até 12x, grava em `pagamentos.parcelas`), PIX (QR Asaas na tela) |
| `/painel/loja/[igreja]/retirada` | vendedor | busca por código ou QR e marca entregue |
| `/painel/loja/[igreja]/caixa?dia=AAAA-MM-DD` | vendedor | fechamento do dia por forma e por vendedor |

## Regras
- Preço e estoque são conferidos no banco (`criar_pedido_loja`), com lock nas variações: duas vendas simultâneas não vendem o mesmo último item.
- `variacoes.estoque` = disponível agora. Pedido online pendente já desconta (reserva).
- Reserva online: PIX/cartão 24 h, boleto 72 h. PIX gerado no PDV: 30 min.
- `expirar_pedidos_loja()` cancela pendentes vencidos e devolve o estoque. Rodar `POST /api/cron/loja` com `Authorization: Bearer $CRON_SECRET` a cada 15 min (n8n).
- `estornar_pedido` (reembolso/cancelamento) agora também devolve estoque de itens não entregues.
- Sem encomenda: todo produto é um lote com estoque (removido em `20261222000102`).
- Parcelamento só na maquininha. Online é à vista. Dinheiro/maquininha só no PDV.
- Venda rápida no balcão pode ir sem identificar o comprador (fica em "Consumidor (balcão)").

## Pendências conhecidas
- Pagamento que cai depois do pedido expirar: tratado em `20261223000101_operacao_eventos` (reativa e marca `requer_atencao` pra conferir estoque).
- Oferecer produtos no checkout da inscrição: a igreja disse que não por enquanto (`produtos.evento_id` fica só como vínculo).
- Uma loja por igreja: Davi vai confirmar.
- Foto do produto é link; upload pro Supabase Storage fica pra depois.

## Dados fictícios
`supabase/seeds/loja.sql` cria uma loja de demonstração na sede: 11 produtos (1 inativo) com 21 variações,
2 vendedores, ~50 vendas de balcão nos últimos 14 dias (datas relativas a quando o seed roda), parcelas na
maquininha, 4 pedidos pagos aguardando retirada e 1 PIX pendente segurando estoque.
Todo id fictício começa com `f1c7`. Para limpar antes de cadastrar os produtos reais:
`supabase/scripts/remover_ficticio_loja.sql`.
Login de dev como vendedora: `DEV_AUTH_PESSOA_ID=f1c70000-0000-0000-0000-0000000000a1`.
