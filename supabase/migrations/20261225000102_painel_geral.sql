-- =====================================================================
-- Painel geral: pedidos de eventos e loja numa lista só + resumo por período
-- =====================================================================

-- security_invoker: quem consulta direto continua preso às policies de pedidos
create or replace view pedidos_painel with (security_invoker = true) as
select p.id, p.igreja_id, p.status, p.origem, p.valor_centavos, p.created_at, p.requer_atencao,
       pe.nome as comprador, pe.telefone,
       case when i.evento_id is not null then 'eventos' else 'loja' end as area,
       case when i.evento_id is not null then i.evento else coalesce(l.itens, 'Loja') end as descricao
from pedidos p
join pessoas pe on pe.id = p.comprador_id
left join lateral (
  select ins.evento_id, e.nome as evento from inscricoes ins join eventos e on e.id = ins.evento_id
  where ins.pedido_id = p.id order by ins.created_at, ins.id limit 1
) i on true
left join lateral (
  select string_agg(it.quantidade || 'x ' || pr.nome, ', ' order by pr.nome) as itens
  from itens_pedido it join variacoes v on v.id = it.variacao_id join produtos pr on pr.id = v.produto_id
  where it.pedido_id = p.id
) l on true;

-- Dinheiro que entrou e saiu no período (datas no horário de Brasília, fim incluso)
create or replace function resumo_financeiro(p_igrejas uuid[], p_de date, p_ate date)
returns table (area text, recebido_centavos bigint, liquido_centavos bigint, reembolsado_centavos bigint)
language sql stable set search_path = public as $$
  with mov as (
    select pg.pedido_id, pg.valor_centavos as bruto, coalesce(pg.valor_liquido_centavos, pg.valor_centavos) as liquido, 0 as reembolso
    from pagamentos pg
    where pg.status in ('confirmado', 'recebido', 'reembolsado') -- o estorno sai pela linha de reembolso
      and (pg.pago_em at time zone 'America/Sao_Paulo')::date between p_de and p_ate
    union all
    select r.pedido_id, 0, 0, r.valor_centavos
    from reembolsos r
    where r.status = 'concluido'
      and (coalesce(r.concluido_em, r.created_at) at time zone 'America/Sao_Paulo')::date between p_de and p_ate
  )
  select case when exists (select 1 from inscricoes i where i.pedido_id = p.id) then 'eventos' else 'loja' end,
         sum(m.bruto), sum(m.liquido), sum(m.reembolso)
  from mov m join pedidos p on p.id = m.pedido_id
  where p.igreja_id = any (p_igrejas)
  group by 1
$$;
revoke execute on function resumo_financeiro(uuid[], date, date) from public, anon, authenticated;
grant execute on function resumo_financeiro(uuid[], date, date) to service_role;

-- O Supabase deste projeto não dá grant automático pro service_role
grant select on pedidos_painel to service_role;
grant execute on all functions in schema public to service_role;
