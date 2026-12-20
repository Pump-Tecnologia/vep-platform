-- =====================================================================
-- Loja, ajustes com as respostas da igreja (2026-12-20):
-- - venda só no balcão por enquanto: venda online vira configuração por igreja (desligada)
-- - sem pré-venda/encomenda: produto é lote com estoque
-- - parcelamento só na maquininha (fica em pagamentos.parcelas)
-- =====================================================================

create table lojas (
  igreja_id     uuid primary key references igrejas(id) on delete cascade,
  venda_online  boolean not null default false,  -- catálogo/checkout no app (Asaas)
  updated_at    timestamptz not null default now()
);
create trigger lojas_updated_at before update on lojas
  for each row execute function set_updated_at();

alter table lojas enable row level security;
create policy lojas_leitura on lojas for select using (true);
create policy lojas_admin on lojas for all using (tem_papel(igreja_id, '{}'))
  with check (tem_papel(igreja_id, '{}'));

-- Sem encomenda: todo item controla estoque
alter table produtos drop constraint produtos_encomenda_prazo;
alter table produtos drop column sob_encomenda, drop column encomenda_ate;

-- Parcelamento da maquininha (crédito) vai até 12x
alter table pagamentos add constraint pagamentos_parcelas_faixa check (parcelas between 1 and 21);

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
  if p_origem = 'online' and not coalesce((select venda_online from lojas where igreja_id = p_igreja), false) then
    raise exception 'LOJA: venda online desligada nesta igreja';
  end if;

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
           v.nome as var_nome, p.nome as prod_nome, p.ativo as prod_ativo, p.igreja_id
      from _itens i
      left join variacoes v on v.id = i.variacao_id
      left join produtos p on p.id = v.produto_id
  loop
    if v_item.igreja_id is distinct from p_igreja or not v_item.var_ativa or not v_item.prod_ativo then
      raise exception 'LOJA: produto indisponível';
    end if;
    if v_item.estoque = 0 then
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
  select v_pedido, i.variacao_id, i.quantidade, v.valor_centavos, true
    from _itens i join variacoes v on v.id = i.variacao_id;

  update variacoes v set estoque = v.estoque - i.quantidade
    from _itens i where v.id = i.variacao_id;

  return query select v_pedido, v_total, (select pe.codigo_retirada from pedidos pe where pe.id = v_pedido);
end $$;

revoke execute on function criar_pedido_loja(uuid, uuid, origem_pedido, uuid, jsonb, timestamptz, text) from public, anon, authenticated;
