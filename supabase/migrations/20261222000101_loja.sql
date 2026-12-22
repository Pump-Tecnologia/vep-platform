-- =====================================================================
-- Loja: catálogo, estoque com reserva, PDV (balcão), retirada e caixa.
-- Reaproveita pedidos/itens_pedido/pagamentos do núcleo de eventos:
-- um pedido pode ter inscrições e/ou itens da loja e gera UMA cobrança.
-- Valores em centavos.
-- =====================================================================

create type categoria_produto as enum ('vestuario', 'livro', 'acessorio', 'evento', 'outro');

-- ---------------------------------------------------------------------
-- Produtos e variações (tabelas criadas em 20261220000002)
-- ---------------------------------------------------------------------
alter table produtos
  add column categoria       categoria_produto not null default 'outro',
  add column sob_encomenda   boolean not null default false,   -- não controla estoque
  add column encomenda_ate   timestamptz,                      -- prazo da pré-venda
  add column ordem           smallint not null default 0,
  add column updated_at      timestamptz not null default now(),
  add constraint produtos_encomenda_prazo check (sob_encomenda or encomenda_ate is null);
create index produtos_igreja_idx on produtos (igreja_id, ativo, ordem);
create trigger produtos_updated_at before update on produtos
  for each row execute function set_updated_at();

alter table variacoes
  add column ativo  boolean not null default true,
  add column ordem  smallint not null default 0;
create index variacoes_produto_idx on variacoes (produto_id, ordem);

-- ---------------------------------------------------------------------
-- Itens do pedido: sabem se reservaram estoque e quem entregou
-- ---------------------------------------------------------------------
alter table itens_pedido
  add column estoque_reservado boolean not null default false,
  add column entregue_por      uuid references pessoas(id);
create index itens_pedido_pedido_idx on itens_pedido (pedido_id);

-- Código curto de retirada (vai no QR e é falado no balcão)
alter table pedidos
  add column codigo_retirada text unique
    default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)); -- sem pgcrypto (no Supabase ele fica no schema extensions)
create index pedidos_comprador_idx on pedidos (comprador_id);

-- ---------------------------------------------------------------------
-- Cria o pedido da loja de forma atômica: trava as variações, confere
-- estoque/prazo, baixa o estoque e grava os itens. Preço vem do banco.
-- p_itens = [{ "variacao_id": uuid, "quantidade": int }, ...]
-- ---------------------------------------------------------------------
create or replace function criar_pedido_loja(
  p_igreja      uuid,
  p_comprador   uuid,
  p_origem      origem_pedido,
  p_vendedor    uuid,
  p_itens       jsonb,
  p_expira_em   timestamptz,
  p_observacao  text default null
) returns table (pedido_id uuid, total integer, codigo_retirada text)
language plpgsql security definer set search_path = public as $$
declare
  v_pedido uuid;
  v_total  integer := 0;
  v_item   record;
begin
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'LOJA: carrinho vazio';
  end if;

  -- Agrupa por variação (mesma variação repetida no carrinho soma)
  drop table if exists _itens;
  create temp table _itens on commit drop as
    select (e->>'variacao_id')::uuid as variacao_id, sum((e->>'quantidade')::int)::int as quantidade
      from jsonb_array_elements(p_itens) e
     group by 1;

  if exists (select 1 from _itens where quantidade is null or quantidade <= 0 or quantidade > 50) then
    raise exception 'LOJA: quantidade inválida';
  end if;

  -- Trava na ordem do id para não dar deadlock entre vendas simultâneas
  perform 1 from variacoes where id in (select variacao_id from _itens) order by id for update;

  for v_item in
    select i.variacao_id, i.quantidade, v.valor_centavos, v.estoque, v.ativo as var_ativa,
           v.nome as var_nome, p.nome as prod_nome, p.ativo as prod_ativo, p.igreja_id,
           p.sob_encomenda, p.encomenda_ate
      from _itens i
      left join variacoes v on v.id = i.variacao_id
      left join produtos p on p.id = v.produto_id
  loop
    if v_item.igreja_id is distinct from p_igreja or not v_item.var_ativa or not v_item.prod_ativo then
      raise exception 'LOJA: produto indisponível';
    end if;
    if v_item.sob_encomenda then
      if v_item.encomenda_ate is not null and now() > v_item.encomenda_ate then
        raise exception 'LOJA: encomendas de "%" encerradas', v_item.prod_nome;
      end if;
    elsif v_item.estoque = 0 then
      raise exception 'LOJA: "% (%)" esgotou', v_item.prod_nome, v_item.var_nome;
    elsif v_item.estoque < v_item.quantidade then
      raise exception 'LOJA: só restam % de "% (%)"', v_item.estoque, v_item.prod_nome, v_item.var_nome;
    end if;
    v_total := v_total + v_item.valor_centavos * v_item.quantidade;
  end loop;

  insert into pedidos (igreja_id, comprador_id, origem, vendedor_id, valor_centavos, expira_em, observacao)
  values (p_igreja, p_comprador, p_origem, p_vendedor, v_total, p_expira_em, p_observacao)
  returning id into v_pedido;

  insert into itens_pedido (pedido_id, variacao_id, quantidade, valor_unitario_centavos, estoque_reservado)
  select v_pedido, i.variacao_id, i.quantidade, v.valor_centavos, not p.sob_encomenda
    from _itens i
    join variacoes v on v.id = i.variacao_id
    join produtos p on p.id = v.produto_id;

  update variacoes v set estoque = v.estoque - i.quantidade
    from _itens i join variacoes vv on vv.id = i.variacao_id join produtos p on p.id = vv.produto_id
   where v.id = i.variacao_id and not p.sob_encomenda;

  return query select v_pedido, v_total, (select pe.codigo_retirada from pedidos pe where pe.id = v_pedido);
end $$;

-- ---------------------------------------------------------------------
-- Estorno agora também devolve o estoque reservado (uma vez só).
-- Substitui a versão de 20261220000002 mantendo o comportamento dela.
-- ---------------------------------------------------------------------
create or replace function estornar_pedido(p_pedido uuid, p_status status_pedido)
returns void language plpgsql security definer set search_path = public as $$
begin
  update pedidos set status = p_status where id = p_pedido;
  update inscricoes set status = 'cancelada' where pedido_id = p_pedido;

  update variacoes v set estoque = v.estoque + ip.quantidade
    from itens_pedido ip
   where ip.pedido_id = p_pedido and ip.estoque_reservado and ip.entregue_em is null
     and v.id = ip.variacao_id;
  update itens_pedido set estoque_reservado = false
   where pedido_id = p_pedido and estoque_reservado and entregue_em is null;
end $$;

-- Pedidos SÓ da loja pendentes e vencidos: expira e devolve estoque.
-- Pedidos com inscrição ficam com a régua de eventos.
create or replace function expirar_pedidos_loja() returns integer
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_n integer := 0;
begin
  for v_id in
    select p.id from pedidos p
     where p.status = 'pendente' and p.expira_em < now()
       and exists (select 1 from itens_pedido ip where ip.pedido_id = p.id)
       and not exists (select 1 from inscricoes i where i.pedido_id = p.id)
     for update skip locked
  loop
    perform estornar_pedido(v_id, 'expirado');
    update pagamentos set status = 'cancelado' where pedido_id = v_id and status in ('pendente', 'vencido');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ---------------------------------------------------------------------
-- Caixa: vendas pagas da loja por dia (fuso de Brasília), vendedor e forma
-- ---------------------------------------------------------------------
create or replace view caixa_loja with (security_invoker = true) as
select p.igreja_id,
       (pg.pago_em at time zone 'America/Sao_Paulo')::date as dia,
       p.origem,
       p.vendedor_id,
       pg.forma,
       count(distinct p.id)::int          as pedidos,
       sum(pg.valor_centavos)::int        as bruto_centavos,
       sum(coalesce(pg.valor_liquido_centavos, pg.valor_centavos))::int as liquido_centavos
  from pedidos p
  join pagamentos pg on pg.pedido_id = p.id and pg.status in ('confirmado', 'recebido')
 where exists (select 1 from itens_pedido ip where ip.pedido_id = p.id)
   and not exists (select 1 from inscricoes i where i.pedido_id = p.id)
 group by 1, 2, 3, 4, 5;

-- ---------------------------------------------------------------------
-- RLS extra: vendedor marca entrega e cria itens; comprador já lê os seus
-- ---------------------------------------------------------------------
create policy itens_equipe on itens_pedido for all using (
  exists (select 1 from pedidos p where p.id = pedido_id and tem_papel(p.igreja_id, '{vendedor}')))
  with check (
  exists (select 1 from pedidos p where p.id = pedido_id and tem_papel(p.igreja_id, '{vendedor}')));

-- Catálogo público só mostra variações ativas de produtos ativos
drop policy variacoes_publico on variacoes;
create policy variacoes_publico on variacoes for select using (
  ativo and exists (select 1 from produtos p where p.id = produto_id and p.ativo));

revoke execute on function criar_pedido_loja(uuid, uuid, origem_pedido, uuid, jsonb, timestamptz, text) from public, anon, authenticated;
revoke execute on function expirar_pedidos_loja() from public, anon, authenticated;
