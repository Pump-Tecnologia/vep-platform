-- =====================================================================
-- Operação dos eventos: baixa manual, nova cobrança, cancelamento,
-- reembolso, expiração de pedidos, recuperação de pendentes (fila de
-- WhatsApp para o n8n), quartos e autorização de menor no check-in.
-- Valores em centavos.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Pedidos: cancelamento e sinal de "precisa de alguém olhar"
-- ---------------------------------------------------------------------
alter table pedidos
  add column cancelado_em         timestamptz,
  add column cancelado_por        uuid references pessoas(id),
  add column motivo_cancelamento  text,
  -- Ex.: pagamento chegou depois de cancelado/expirado e não deu pra reativar
  add column requer_atencao       text;
create index pedidos_expiracao_idx on pedidos (expira_em) where status = 'pendente';
create index pedidos_atencao_idx on pedidos (igreja_id) where requer_atencao is not null;

-- Cobrança cancelada aqui precisa ser apagada na Asaas (o cron faz isso)
alter table pagamentos
  add column asaas_cancelado_em  timestamptz,
  add column observacao          text;
create index pagamentos_cancelar_asaas_idx on pagamentos (id)
  where gateway = 'asaas' and status = 'cancelado' and asaas_cancelado_em is null;

-- ---------------------------------------------------------------------
-- Histórico de tudo que a equipe ou o sistema fez num pedido
-- ---------------------------------------------------------------------
create table historico_pedido (
  id          bigint generated always as identity primary key,
  pedido_id   uuid not null references pedidos(id) on delete cascade,
  acao        text not null,  -- baixa_manual, nova_cobranca, cancelamento, reembolso, expiracao,
                              -- reativacao, pagamento_apos_cancelamento, transferencia
  feito_por   uuid references pessoas(id),  -- null = sistema
  detalhes    jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index historico_pedido_idx on historico_pedido (pedido_id, created_at);

-- ---------------------------------------------------------------------
-- Reembolsos (Asaas ou devolução em mãos)
-- ---------------------------------------------------------------------
create type status_reembolso as enum ('em_andamento', 'concluido', 'falhou');

create table reembolsos (
  id              uuid primary key default gen_random_uuid(),
  pedido_id       uuid not null references pedidos(id) on delete cascade,
  pagamento_id    uuid not null references pagamentos(id),
  valor_centavos  integer not null check (valor_centavos > 0),
  gateway         text not null check (gateway in ('asaas', 'manual')),
  status          status_reembolso not null default 'em_andamento',
  motivo          text not null,
  feito_por       uuid references pessoas(id),
  erro            text,
  created_at      timestamptz not null default now(),
  concluido_em    timestamptz
);
create index reembolsos_pedido_idx on reembolsos (pedido_id);
create index reembolsos_pagamento_idx on reembolsos (pagamento_id);

-- Quanto já entrou e quanto saiu. Pagamento estornado continua contando em 'pago';
-- a saída está em reembolsos (nunca nos dois lados).
create or replace function pedido_saldo(p_pedido uuid)
returns table (valor integer, pago integer, reembolsado integer, saldo integer)
language sql stable security definer set search_path = public as $$
  with v as (
    select p.valor_centavos as valor,
      coalesce((select sum(valor_centavos) from pagamentos
                 where pedido_id = p.id and status in ('confirmado', 'recebido', 'reembolsado')), 0)::int as pago,
      coalesce((select sum(valor_centavos) from reembolsos
                 where pedido_id = p.id and status <> 'falhou'), 0)::int as reembolsado
    from pedidos p where p.id = p_pedido)
  select valor, pago, reembolsado, (valor - (pago - reembolsado))::int from v
$$;

-- ---------------------------------------------------------------------
-- Confirmação de pagamento (substitui a versão do núcleo).
-- Novidade: pagamento que chega depois do pedido expirar reativa as
-- inscrições se der; se o pedido foi cancelado pela equipe, ou alguém
-- já ocupou a vaga, marca requer_atencao para o financeiro decidir.
-- ---------------------------------------------------------------------
create or replace function confirmar_pagamento(
  p_pagamento uuid, p_status status_pagamento, p_valor_liquido integer, p_pago_em timestamptz
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_pedido uuid; v_status status_pedido; v_saldo integer; v_parcelado boolean;
  v_conflitos integer;
begin
  update pagamentos
     set status = p_status,
         valor_liquido_centavos = coalesce(p_valor_liquido, valor_liquido_centavos),
         pago_em = coalesce(pago_em, p_pago_em)
   where id = p_pagamento
  returning pedido_id into v_pedido;

  if v_pedido is null then raise exception 'pagamento % não encontrado', p_pagamento; end if;

  select status into v_status from pedidos where id = v_pedido for update;
  select saldo into v_saldo from pedido_saldo(v_pedido);
  -- Parcelado no cartão: a primeira parcela confirmada já garante o ingresso
  v_parcelado := exists (select 1 from pagamentos where pedido_id = v_pedido
                          and asaas_installment_id is not null and status in ('confirmado', 'recebido'));

  if v_saldo > 0 and not v_parcelado then return; end if;

  if v_status = 'pendente' then
    update pedidos set status = 'pago' where id = v_pedido;
    update inscricoes set status = 'confirmada' where pedido_id = v_pedido and status = 'pendente';

  elsif v_status = 'expirado' then
    -- Reativa quem ainda não tem outra inscrição ativa no mesmo evento
    update inscricoes i set status = 'confirmada'
     where i.pedido_id = v_pedido and i.status = 'cancelada'
       and not exists (select 1 from inscricoes o
                        where o.evento_id = i.evento_id and o.pessoa_id = i.pessoa_id
                          and o.status <> 'cancelada' and o.id <> i.id);
    select count(*) into v_conflitos from inscricoes where pedido_id = v_pedido and status = 'cancelada';
    update pedidos set status = 'pago',
           requer_atencao = case
             when v_conflitos > 0 then 'Pagamento chegou depois de expirar e ' || v_conflitos || ' inscrição(ões) não puderam ser reativadas (pessoa já inscrita em outro pedido). Avaliar reembolso.'
             when exists (select 1 from itens_pedido where pedido_id = v_pedido) then 'Pagamento chegou depois de expirar: conferir estoque dos itens da loja.'
             else requer_atencao end
     where id = v_pedido;
    insert into historico_pedido (pedido_id, acao, detalhes)
    values (v_pedido, 'reativacao', jsonb_build_object('pagamento_id', p_pagamento, 'nao_reativadas', v_conflitos));

  elsif v_status = 'cancelado' then
    update pedidos set requer_atencao = 'Pagamento recebido com o pedido cancelado. Reembolsar ou reativar.'
     where id = v_pedido;
    insert into historico_pedido (pedido_id, acao, detalhes)
    values (v_pedido, 'pagamento_apos_cancelamento', jsonb_build_object('pagamento_id', p_pagamento));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Cancelamento de inscrições (todas ou parte de um pedido).
-- Libera vaga, ônibus e quarto. Pedido pendente tem o valor recalculado;
-- se não sobrar ninguém (nem item da loja), o pedido inteiro é cancelado.
-- Reembolso é outra etapa (feita pelo app, que fala com a Asaas).
-- ---------------------------------------------------------------------
create or replace function cancelar_inscricoes(
  p_pedido uuid, p_inscricoes uuid[], p_por uuid, p_motivo text
) returns table (cancelou_pedido boolean, novo_valor integer)
language plpgsql security definer set search_path = public as $$
declare v_status status_pedido; v_restantes integer; v_itens integer; v_valor integer; v_n integer;
begin
  select status into v_status from pedidos where id = p_pedido for update;
  if v_status is null then raise exception 'pedido não encontrado'; end if;
  if v_status not in ('pendente', 'pago') then raise exception 'pedido já está %', v_status; end if;

  update inscricoes set status = 'cancelada', quarto_id = null
   where pedido_id = p_pedido and status <> 'cancelada'
     and (p_inscricoes is null or id = any(p_inscricoes));
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'nenhuma inscrição ativa para cancelar'; end if;

  select count(*) into v_restantes from inscricoes where pedido_id = p_pedido and status <> 'cancelada';
  select count(*) into v_itens from itens_pedido where pedido_id = p_pedido and entregue_em is null;

  if v_restantes = 0 and v_itens = 0 then
    perform estornar_pedido(p_pedido, 'cancelado');
    update pedidos set cancelado_em = now(), cancelado_por = p_por, motivo_cancelamento = p_motivo
     where id = p_pedido;
    update pagamentos set status = 'cancelado'
     where pedido_id = p_pedido and status in ('pendente', 'vencido');
    cancelou_pedido := true;
  else
    cancelou_pedido := false;
    -- Valor do pedido passa a ser o que sobrou. Pago: a diferença vira crédito
    -- (saldo negativo) até o reembolso. Pendente: a cobrança antiga é cancelada
    -- e o app/comprador gera outra com o valor novo.
    select coalesce(sum(valor_centavos), 0) into v_valor from inscricoes
     where pedido_id = p_pedido and status <> 'cancelada';
    select v_valor + coalesce(sum(quantidade * valor_unitario_centavos), 0) into v_valor
      from itens_pedido where pedido_id = p_pedido;
    update pedidos set valor_centavos = v_valor where id = p_pedido;
    if v_status = 'pendente' then
      update pagamentos set status = 'cancelado'
       where pedido_id = p_pedido and status in ('pendente', 'vencido');
    end if;
  end if;

  select valor_centavos into novo_valor from pedidos where id = p_pedido;
  insert into historico_pedido (pedido_id, acao, feito_por, detalhes)
  values (p_pedido, 'cancelamento', p_por,
          jsonb_build_object('inscricoes', p_inscricoes, 'motivo', p_motivo, 'pedido_cancelado', cancelou_pedido));
  return next;
end $$;

-- ---------------------------------------------------------------------
-- Expiração: pedido online (com inscrição) não pago no prazo libera a vaga.
-- Pedidos só da loja continuam com expirar_pedidos_loja().
-- As cobranças viram 'cancelado' aqui e o cron apaga na Asaas.
-- ---------------------------------------------------------------------
create or replace function expirar_pedidos_eventos(p_agora timestamptz default now())
returns integer language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_n integer := 0;
begin
  for v_id in
    select p.id from pedidos p
     where p.status = 'pendente' and p.origem = 'online'
       and p.expira_em is not null and p.expira_em < p_agora
       and exists (select 1 from inscricoes i where i.pedido_id = p.id)
       and not exists (select 1 from pagamentos pg where pg.pedido_id = p.id
                        and pg.status in ('confirmado', 'recebido'))
     for update skip locked
  loop
    perform estornar_pedido(v_id, 'expirado');
    update inscricoes set quarto_id = null where pedido_id = v_id;
    update pagamentos set status = 'cancelado' where pedido_id = v_id and status in ('pendente', 'vencido');
    insert into historico_pedido (pedido_id, acao) values (v_id, 'expiracao');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ---------------------------------------------------------------------
-- Fila de WhatsApp (só para ajudar a fechar pagamentos pendentes).
-- O app agenda; o n8n busca, envia pelo provedor e devolve o status.
-- ---------------------------------------------------------------------
create type status_mensagem as enum ('pendente', 'processando', 'enviado', 'falhou', 'cancelado');

create table fila_whatsapp (
  id             uuid primary key default gen_random_uuid(),
  igreja_id      uuid not null references igrejas(id),
  pedido_id      uuid references pedidos(id) on delete cascade,
  pessoa_id      uuid references pessoas(id),
  telefone       text not null check (telefone ~ '^\d{10,13}$'),
  modelo         text not null,     -- pagamento_lembrete, pagamento_ultimo_aviso
  variaveis      jsonb not null default '{}',
  agendado_para  timestamptz not null,
  status         status_mensagem not null default 'pendente',
  tentativas     smallint not null default 0,
  reservado_em   timestamptz,
  enviado_em     timestamptz,
  erro           text,
  created_at     timestamptz not null default now(),
  unique (pedido_id, modelo)
);
create index fila_whatsapp_pendentes_idx on fila_whatsapp (agendado_para) where status = 'pendente';

-- Regras da régua por igreja (padrão: lembrete 2h depois, último aviso 12h antes de expirar)
create table regua_pagamento (
  igreja_id                 uuid primary key references igrejas(id) on delete cascade,
  ativa                     boolean not null default true,
  lembrete_apos_minutos     integer not null default 120 check (lembrete_apos_minutos > 0),
  ultimo_aviso_antes_minutos integer not null default 720 check (ultimo_aviso_antes_minutos > 0),
  janela_inicio             time not null default '08:00',  -- não manda mensagem de madrugada
  janela_fim                time not null default '21:00'
);

-- Joga o horário para dentro da janela permitida (fuso de Brasília)
create or replace function ajustar_janela(p_quando timestamptz, p_inicio time, p_fim time)
returns timestamptz language sql immutable as $$
  select case
    when (p_quando at time zone 'America/Sao_Paulo')::time < p_inicio
      then ((p_quando at time zone 'America/Sao_Paulo')::date + p_inicio) at time zone 'America/Sao_Paulo'
    when (p_quando at time zone 'America/Sao_Paulo')::time > p_fim
      then ((p_quando at time zone 'America/Sao_Paulo')::date + 1 + p_inicio) at time zone 'America/Sao_Paulo'
    else p_quando end
$$;

-- Agenda os lembretes dos pedidos pendentes e cancela os que não fazem mais sentido
create or replace function agendar_lembretes_pagamento(p_agora timestamptz default now())
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer := 0; v_m integer;
begin
  update fila_whatsapp f set status = 'cancelado'
    from pedidos p
   where f.pedido_id = p.id and f.status = 'pendente' and f.modelo like 'pagamento_%'
     and p.status <> 'pendente';

  -- Reserva que travou (n8n caiu no meio) volta para a fila
  update fila_whatsapp set status = 'pendente', reservado_em = null
   where status = 'processando' and reservado_em < p_agora - interval '15 minutes';

  with alvo as (
    select p.id, p.igreja_id, p.comprador_id, pe.telefone, p.created_at, p.expira_em,
           coalesce(r.lembrete_apos_minutos, 120) as apos,
           coalesce(r.ultimo_aviso_antes_minutos, 720) as antes,
           coalesce(r.janela_inicio, '08:00') as ini, coalesce(r.janela_fim, '21:00') as fim
      from pedidos p
      join pessoas pe on pe.id = p.comprador_id
      left join regua_pagamento r on r.igreja_id = p.igreja_id
     where p.status = 'pendente' and p.origem = 'online'
       and p.expira_em > p_agora
       and pe.telefone ~ '^\d{10,13}$'
       and coalesce(r.ativa, true)
       and exists (select 1 from inscricoes i where i.pedido_id = p.id)
  )
  insert into fila_whatsapp (igreja_id, pedido_id, pessoa_id, telefone, modelo, agendado_para)
  select igreja_id, id, comprador_id, telefone, 'pagamento_lembrete',
         ajustar_janela(created_at + make_interval(mins => apos), ini, fim)
    from alvo
   where created_at + make_interval(mins => apos) < expira_em - make_interval(mins => antes)
  union all
  select igreja_id, id, comprador_id, telefone, 'pagamento_ultimo_aviso',
         ajustar_janela(greatest(expira_em - make_interval(mins => antes), p_agora), ini, fim)
    from alvo
  on conflict (pedido_id, modelo) do nothing;
  get diagnostics v_m = row_count;
  v_n := v_n + v_m;
  return v_n;
end $$;

-- n8n pega um lote de mensagens vencidas (sem duas execuções pegarem a mesma)
create or replace function reservar_fila_whatsapp(p_limite integer default 50, p_agora timestamptz default now())
returns setof fila_whatsapp language plpgsql security definer set search_path = public as $$
begin
  return query
  update fila_whatsapp f set status = 'processando', reservado_em = p_agora, tentativas = f.tentativas + 1
   where f.id in (
     select id from fila_whatsapp
      where status = 'pendente' and agendado_para <= p_agora
      order by agendado_para
      limit p_limite
      for update skip locked)
  returning f.*;
end $$;

-- ---------------------------------------------------------------------
-- Quartos
-- ---------------------------------------------------------------------
alter table quartos
  add column bloco  text,                         -- ala/prédio, para agrupar
  add column ordem  smallint not null default 0,
  add column reservado_equipe boolean not null default false; -- fora da distribuição automática
create index quartos_evento_idx on quartos (evento_id, ordem);
create index inscricoes_quarto_idx on inscricoes (quarto_id) where quarto_id is not null;

-- Garante capacidade e sexo do quarto mesmo com duas pessoas mexendo ao mesmo tempo
create or replace function validar_quarto() returns trigger
language plpgsql security definer set search_path = public as $$
declare q quartos; v_ocupados integer; v_sexo sexo;
begin
  if new.quarto_id is null or new.status = 'cancelada' then return new; end if;
  if tg_op = 'UPDATE' and new.quarto_id is not distinct from old.quarto_id and old.status <> 'cancelada' then
    return new;
  end if;
  select * into q from quartos where id = new.quarto_id for update;
  if q.evento_id <> new.evento_id then raise exception 'Quarto de outro evento.'; end if;
  select count(*) into v_ocupados from inscricoes
   where quarto_id = new.quarto_id and status <> 'cancelada' and id <> new.id;
  if v_ocupados >= q.capacidade then
    raise exception 'Quarto % está cheio (% vagas).', q.nome, q.capacidade using errcode = 'P0001';
  end if;
  if q.sexo is not null then
    select sexo into v_sexo from pessoas where id = new.pessoa_id;
    if v_sexo is distinct from q.sexo then
      raise exception 'Quarto % é só %.', q.nome, case q.sexo when 'M' then 'masculino' else 'feminino' end
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger inscricoes_validar_quarto before insert or update of quarto_id, status on inscricoes
  for each row execute function validar_quarto();

-- ---------------------------------------------------------------------
-- Autorização de menor: pode ser feita na chegada (papel assinado /
-- responsável presente) e é conferida no check-in.
-- ---------------------------------------------------------------------
alter table autorizacoes_menor
  alter column responsavel_cpf drop not null,
  add column origem        text not null default 'online' check (origem in ('online', 'presencial')),
  add column registrada_por uuid references pessoas(id),
  add column conferida_em  timestamptz,
  add column conferida_por uuid references pessoas(id);

alter table checkins add column observacao text;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table historico_pedido enable row level security;
alter table reembolsos enable row level security;
alter table fila_whatsapp enable row level security;   -- só service role
alter table regua_pagamento enable row level security;

create policy historico_equipe on historico_pedido for select using (
  exists (select 1 from pedidos p where p.id = pedido_id and tem_papel(p.igreja_id, '{secretaria,financeiro}')));
create policy reembolsos_equipe on reembolsos for select using (
  exists (select 1 from pedidos p where p.id = pedido_id and tem_papel(p.igreja_id, '{financeiro}')));
create policy regua_equipe on regua_pagamento for all using (tem_papel(igreja_id, '{financeiro}'))
  with check (tem_papel(igreja_id, '{financeiro}'));

revoke execute on function cancelar_inscricoes(uuid, uuid[], uuid, text) from public, anon, authenticated;
revoke execute on function expirar_pedidos_eventos(timestamptz) from public, anon, authenticated;
revoke execute on function agendar_lembretes_pagamento(timestamptz) from public, anon, authenticated;
revoke execute on function reservar_fila_whatsapp(integer, timestamptz) from public, anon, authenticated;
revoke execute on function confirmar_pagamento(uuid, status_pagamento, integer, timestamptz) from public, anon, authenticated;
revoke execute on function pedido_saldo(uuid) from public, anon, authenticated;
