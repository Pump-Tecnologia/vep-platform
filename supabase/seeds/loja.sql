-- =====================================================================
-- Loja: DADOS FICTÍCIOS para desenvolvimento e demonstração.
-- Tudo aqui tem id começando com f1c7 (de "fictício") para sair fácil:
--   supabase/scripts/remover_ficticio_loja.sql
-- Produtos, preços, estoques, vendedores e vendas são inventados.
-- =====================================================================
insert into lojas (igreja_id, venda_online) values ('00000000-0000-0000-0000-000000000001', false)
on conflict (igreja_id) do nothing;

-- Equipe da loja (login de dev: DEV_AUTH_PESSOA_ID=f1c70000-0000-0000-0000-0000000000a1)
insert into pessoas (id, nome, telefone, email) values
  ('f1c70000-0000-0000-0000-0000000000a1', 'Ana Vendedora (fictícia)', '00999990001', 'ana.loja@exemplo.com'),
  ('f1c70000-0000-0000-0000-0000000000a2', 'Bruno Caixa (fictício)',   '00999990002', 'bruno.loja@exemplo.com');
insert into vinculos (pessoa_id, igreja_id, status) values
  ('f1c70000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000001', 'membro'),
  ('f1c70000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000001', 'membro');
insert into papeis (pessoa_id, igreja_id, papel) values
  ('f1c70000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000001', 'vendedor'),
  ('f1c70000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000001', 'vendedor');

-- Compradores
insert into pessoas (id, nome, telefone) values
  ('f1c70000-0000-0000-0000-0000000000b0', 'Consumidor (balcão)', null),
  ('f1c70000-0000-0000-0000-0000000000b1', 'Maria Souza (fictícia)',    '00988880001'),
  ('f1c70000-0000-0000-0000-0000000000b2', 'João Pereira (fictício)',   '00988880002'),
  ('f1c70000-0000-0000-0000-0000000000b3', 'Carla Mendes (fictícia)',   '00988880003'),
  ('f1c70000-0000-0000-0000-0000000000b4', 'Pedro Lima (fictício)',     '00988880004'),
  ('f1c70000-0000-0000-0000-0000000000b5', 'Lucas Andrade (fictício)',  '00988880005');

-- ---------------------------------------------------------------------
-- Catálogo
-- ---------------------------------------------------------------------
insert into produtos (id, igreja_id, nome, descricao, categoria, ordem, evento_id) values
  ('f1c70000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-000000000001', 'Camiseta Vida e Paz',        'Algodão penteado, estampa frente.', 'vestuario', 1, null),
  ('f1c70000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-000000000001', 'Baby look Vida e Paz',       'Modelagem feminina.',               'vestuario', 2, null),
  ('f1c70000-0000-0000-0000-00000000c003', '00000000-0000-0000-0000-000000000001', 'Moletom Vida e Paz',         'Com capuz.',                         'vestuario', 3, null),
  ('f1c70000-0000-0000-0000-00000000c004', '00000000-0000-0000-0000-000000000001', 'Camiseta Power Camp 2027',   'Lote do retiro.',                    'evento',    0, '00000000-0000-0000-0000-0000000000e1'),
  ('f1c70000-0000-0000-0000-00000000c005', '00000000-0000-0000-0000-000000000001', 'Escola de Células 1',        'Livro do 1º ano.',                   'livro',     10, null),
  ('f1c70000-0000-0000-0000-00000000c006', '00000000-0000-0000-0000-000000000001', 'Escola de Células 2',        'Livro do 2º ano.',                   'livro',     11, null),
  ('f1c70000-0000-0000-0000-00000000c007', '00000000-0000-0000-0000-000000000001', 'Discipulado GUI - Módulo 1', 'Livro do discipulador.',             'livro',     12, null),
  ('f1c70000-0000-0000-0000-00000000c008', '00000000-0000-0000-0000-000000000001', 'Caneca Vida e Paz',          'Porcelana 325 ml.',                  'acessorio', 20, null),
  ('f1c70000-0000-0000-0000-00000000c009', '00000000-0000-0000-0000-000000000001', 'Boné Vida e Paz',            'Aba curva, regulável.',              'acessorio', 21, null),
  ('f1c70000-0000-0000-0000-00000000c010', '00000000-0000-0000-0000-000000000001', 'Squeeze',                    'Alumínio 500 ml.',                   'acessorio', 22, null),
  ('f1c70000-0000-0000-0000-00000000c011', '00000000-0000-0000-0000-000000000001', 'Camiseta edição 2025',       'Fora de linha.',                     'vestuario', 99, null);
update produtos set ativo = false where id = 'f1c70000-0000-0000-0000-00000000c011';

-- Estoque inicial (as vendas abaixo descontam)
insert into variacoes (id, produto_id, nome, valor_centavos, estoque, ordem)
select ('f1c70000-0000-0000-0000-0000000d' || lpad(n::text, 4, '0'))::uuid, produto, nome, valor, estoque, ordem
from (values
  (1,  'f1c70000-0000-0000-0000-00000000c001'::uuid, 'P',     5000, 25, 1),
  (2,  'f1c70000-0000-0000-0000-00000000c001'::uuid, 'M',     5000, 40, 2),
  (3,  'f1c70000-0000-0000-0000-00000000c001'::uuid, 'G',     5000, 35, 3),
  (4,  'f1c70000-0000-0000-0000-00000000c001'::uuid, 'GG',    5500, 12, 4),
  (5,  'f1c70000-0000-0000-0000-00000000c002'::uuid, 'P',     5000, 20, 1),
  (6,  'f1c70000-0000-0000-0000-00000000c002'::uuid, 'M',     5000, 25, 2),
  (7,  'f1c70000-0000-0000-0000-00000000c002'::uuid, 'G',     5000, 6,  3),
  (8,  'f1c70000-0000-0000-0000-00000000c003'::uuid, 'M',     12000, 10, 1),
  (9,  'f1c70000-0000-0000-0000-00000000c003'::uuid, 'G',     12000, 8,  2),
  (10, 'f1c70000-0000-0000-0000-00000000c004'::uuid, 'P',     6000, 30, 1),
  (11, 'f1c70000-0000-0000-0000-00000000c004'::uuid, 'M',     6000, 60, 2),
  (12, 'f1c70000-0000-0000-0000-00000000c004'::uuid, 'G',     6000, 60, 3),
  (13, 'f1c70000-0000-0000-0000-00000000c004'::uuid, 'GG',    6500, 20, 4),
  (14, 'f1c70000-0000-0000-0000-00000000c005'::uuid, 'Único', 4500, 50, 1),
  (15, 'f1c70000-0000-0000-0000-00000000c006'::uuid, 'Único', 4500, 40, 1),
  (16, 'f1c70000-0000-0000-0000-00000000c007'::uuid, 'Único', 3500, 30, 1),
  (17, 'f1c70000-0000-0000-0000-00000000c008'::uuid, 'Branca', 3500, 24, 1),
  (18, 'f1c70000-0000-0000-0000-00000000c008'::uuid, 'Preta',  3500, 3,  2),
  (19, 'f1c70000-0000-0000-0000-00000000c009'::uuid, 'Preto',  4000, 15, 1),
  (20, 'f1c70000-0000-0000-0000-00000000c010'::uuid, 'Único', 3000, 0,  1),
  (21, 'f1c70000-0000-0000-0000-00000000c011'::uuid, 'M',     4000, 0,  1)
) as t(n, produto, nome, valor, estoque, ordem);

-- ---------------------------------------------------------------------
-- Vendas de balcão dos últimos 14 dias (determinístico: hashtext em vez de random)
-- Pedido = 1 a 3 itens; formas: dinheiro, maquininha (parcelado às vezes) e PIX.
-- ---------------------------------------------------------------------
create temp table _vendas as
select n,
       ('f1c70000-0000-0000-0001-' || lpad(n::text, 12, '0'))::uuid as pedido_id,
       -- concentra vendas nos domingos e quintas (dias de culto), 19h-22h
       (date_trunc('day', now() at time zone 'America/Sao_Paulo') - ((n % 14) || ' days')::interval
         + ((19 + abs(hashtext('h' || n)) % 3) || ' hours')::interval
         + ((abs(hashtext('m' || n)) % 60) || ' minutes')::interval) at time zone 'America/Sao_Paulo' as quando,
       (array['DINHEIRO', 'MAQUININHA', 'MAQUININHA', 'PIX'])[1 + abs(hashtext('f' || n)) % 4]::forma_pagamento as forma,
       case when abs(hashtext('v' || n)) % 3 = 0 then 'f1c70000-0000-0000-0000-0000000000a2'::uuid
            else 'f1c70000-0000-0000-0000-0000000000a1'::uuid end as vendedor,
       ('f1c70000-0000-0000-0000-0000000000b' || (abs(hashtext('c' || n)) % 6))::uuid as comprador
  from generate_series(1, 90) n
 where extract(dow from (now() at time zone 'America/Sao_Paulo') - ((n % 14) || ' days')::interval) in (0, 4)
    or abs(hashtext('d' || n)) % 4 = 0
    or n % 14 = 0;  -- sempre tem venda hoje, pra tela de Caixa abrir com dados

create temp table _itens_venda as
select v.pedido_id, ('f1c70000-0000-0000-0000-0000000d' || lpad((1 + abs(hashtext('i' || v.n || k)) % 19)::text, 4, '0'))::uuid as variacao_id,
       1 + abs(hashtext('q' || v.n || k)) % 2 as quantidade
  from _vendas v, generate_series(1, 1 + abs(hashtext('k' || v.n)) % 3) k;
-- variação repetida no mesmo pedido vira uma linha só
create temp table _itens_agrup as
select i.pedido_id, i.variacao_id, sum(i.quantidade)::int as quantidade, va.valor_centavos
  from _itens_venda i join variacoes va on va.id = i.variacao_id
 where va.id not in ('f1c70000-0000-0000-0000-0000000d0020')  -- squeeze esgotado
 group by 1, 2, 4;

insert into pedidos (id, igreja_id, comprador_id, origem, status, valor_centavos, vendedor_id, created_at, updated_at)
select v.pedido_id, '00000000-0000-0000-0000-000000000001', v.comprador, 'balcao', 'pago',
       (select sum(quantidade * valor_centavos) from _itens_agrup a where a.pedido_id = v.pedido_id),
       v.vendedor, v.quando, v.quando
  from _vendas v
 where exists (select 1 from _itens_agrup a where a.pedido_id = v.pedido_id);

insert into itens_pedido (pedido_id, variacao_id, quantidade, valor_unitario_centavos, estoque_reservado, entregue_em, entregue_por)
select a.pedido_id, a.variacao_id, a.quantidade, a.valor_centavos, false,
       -- 4 pedidos pagos ainda não retirados (aparecem na tela de Retirada)
       case when v.n in (select n from _vendas order by n limit 4) then null else v.quando end,
       case when v.n in (select n from _vendas order by n limit 4) then null else v.vendedor end
  from _itens_agrup a join _vendas v on v.pedido_id = a.pedido_id;

insert into pagamentos (pedido_id, gateway, forma, status, valor_centavos, valor_liquido_centavos, parcelas,
                        asaas_payment_id, vencimento, pago_em, recebido_por, created_at)
select p.id,
       case when v.forma = 'PIX' then 'asaas' else 'manual' end,
       v.forma, 'recebido', p.valor_centavos,
       case when v.forma = 'PIX' then p.valor_centavos - 99 else p.valor_centavos end,  -- taxa fictícia do PIX
       case when v.forma = 'MAQUININHA' and p.valor_centavos >= 10000 then 1 + abs(hashtext('p' || v.n)) % 3 else 1 end,
       case when v.forma = 'PIX' then 'pay_ficticio_' || v.n end,
       case when v.forma = 'PIX' then v.quando::date end,
       v.quando,
       case when v.forma = 'PIX' then null else v.vendedor end,
       v.quando
  from pedidos p join _vendas v on v.pedido_id = p.id;

-- Baixa do estoque pelo que foi vendido
update variacoes va set estoque = greatest(0, va.estoque - s.qtd)
  from (select variacao_id, sum(quantidade)::int as qtd from _itens_agrup group by 1) s
 where va.id = s.variacao_id;

-- Um PIX gerado no balcão agora e ainda não pago (reserva estoque por 30 min)
insert into pedidos (id, igreja_id, comprador_id, origem, status, valor_centavos, vendedor_id, expira_em)
values ('f1c70000-0000-0000-0002-000000000001', '00000000-0000-0000-0000-000000000001',
        'f1c70000-0000-0000-0000-0000000000b3', 'balcao', 'pendente', 12000,
        'f1c70000-0000-0000-0000-0000000000a1', now() + interval '30 minutes');
insert into itens_pedido (pedido_id, variacao_id, quantidade, valor_unitario_centavos, estoque_reservado)
values ('f1c70000-0000-0000-0002-000000000001', 'f1c70000-0000-0000-0000-0000000d0011', 2, 6000, true);
update variacoes set estoque = estoque - 2 where id = 'f1c70000-0000-0000-0000-0000000d0011';
insert into pagamentos (pedido_id, gateway, forma, status, valor_centavos, asaas_payment_id, vencimento)
values ('f1c70000-0000-0000-0002-000000000001', 'asaas', 'PIX', 'pendente', 12000, 'pay_ficticio_pendente', current_date);
-- Nunca existiu na Asaas: marcado como já resolvido lá pra o cron não tentar apagar quando expirar
update pagamentos set asaas_cancelado_em = now(), observacao = 'Fictício: não existe na Asaas' where asaas_payment_id = 'pay_ficticio_pendente';

drop table _vendas, _itens_venda, _itens_agrup;
