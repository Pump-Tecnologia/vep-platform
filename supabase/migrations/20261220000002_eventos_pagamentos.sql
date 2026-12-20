-- =====================================================================
-- Eventos, lotes, inscrições, pedidos genéricos (evento + loja),
-- pagamentos Asaas/manuais, autorização de menores e check-in.
-- Valores sempre em centavos (integer) para evitar erro de arredondamento.
-- =====================================================================

create type status_evento as enum ('rascunho', 'publicado', 'encerrado', 'cancelado');
create type origem_pedido as enum ('online', 'balcao', 'importacao');
create type status_pedido as enum ('pendente', 'pago', 'cancelado', 'reembolsado', 'expirado');
create type status_inscricao as enum ('pendente', 'confirmada', 'cancelada');
create type forma_pagamento as enum ('PIX', 'BOLETO', 'CREDIT_CARD', 'UNDEFINED', 'DINHEIRO', 'MAQUININHA', 'ISENTO');
create type status_pagamento as enum ('pendente', 'confirmado', 'recebido', 'vencido', 'reembolsado', 'cancelado');

-- ---------------------------------------------------------------------
-- Eventos
-- ---------------------------------------------------------------------
create table eventos (
  id                    uuid primary key default gen_random_uuid(),
  igreja_id             uuid not null references igrejas(id),
  slug                  text not null unique check (slug ~ '^[a-z0-9-]+$'),
  nome                  text not null,
  descricao             text,
  local                 text,
  inicio                timestamptz not null,
  fim                   timestamptz not null,
  status                status_evento not null default 'rascunho',
  capa_url              text,
  max_parcelas          smallint not null default 1 check (max_parcelas between 1 and 21),
  exige_autorizacao_menor boolean not null default true,
  idade_maioridade      smallint not null default 18,
  tem_onibus            boolean not null default false,
  tem_hospedagem        boolean not null default false,
  created_at            timestamptz not null default now(),
  check (fim > inicio)
);

-- Ex.: Adulto, Criança 6-11, Criança 0-5 (isenta)
create table tipos_ingresso (
  id          uuid primary key default gen_random_uuid(),
  evento_id   uuid not null references eventos(id) on delete cascade,
  nome        text not null,
  idade_min   smallint,
  idade_max   smallint,
  ordem       smallint not null default 0
);

create table lotes (
  id          uuid primary key default gen_random_uuid(),
  evento_id   uuid not null references eventos(id) on delete cascade,
  nome        text not null,             -- "1º lote"
  ordem       smallint not null,
  inicio      timestamptz not null,
  fim         timestamptz not null,
  vagas       integer check (vagas is null or vagas > 0), -- null = sem limite próprio
  unique (evento_id, ordem),
  check (fim > inicio)
);

create table precos (
  lote_id           uuid not null references lotes(id) on delete cascade,
  tipo_ingresso_id  uuid not null references tipos_ingresso(id) on delete cascade,
  valor_centavos    integer not null check (valor_centavos >= 0),
  primary key (lote_id, tipo_ingresso_id)
);

create table onibus (
  id            uuid primary key default gen_random_uuid(),
  evento_id     uuid not null references eventos(id) on delete cascade,
  nome          text not null,
  cidade_saida  text not null,
  local_saida   text,
  saida_em      timestamptz,
  capacidade    smallint not null check (capacidade > 0)
);

create table quartos (
  id          uuid primary key default gen_random_uuid(),
  evento_id   uuid not null references eventos(id) on delete cascade,
  nome        text not null,
  capacidade  smallint not null check (capacidade > 0),
  sexo        sexo,          -- null = misto/família
  observacao  text
);

-- ---------------------------------------------------------------------
-- Loja (produtos) — usa o mesmo pedido/pagamento dos eventos
-- ---------------------------------------------------------------------
create table produtos (
  id          uuid primary key default gen_random_uuid(),
  igreja_id   uuid not null references igrejas(id),
  nome        text not null,
  descricao   text,
  foto_url    text,
  ativo       boolean not null default true,
  evento_id   uuid references eventos(id), -- produto vinculado a evento (ex.: camiseta do Power Camp)
  created_at  timestamptz not null default now()
);

create table variacoes (
  id              uuid primary key default gen_random_uuid(),
  produto_id      uuid not null references produtos(id) on delete cascade,
  nome            text not null,          -- "M / Preta"
  sku             text,
  valor_centavos  integer not null check (valor_centavos >= 0),
  estoque         integer not null default 0 check (estoque >= 0)
);

-- ---------------------------------------------------------------------
-- Pedidos (um pedido = uma cobrança). Contém inscrições e/ou itens da loja.
-- ---------------------------------------------------------------------
create table pedidos (
  id              uuid primary key default gen_random_uuid(),
  igreja_id       uuid not null references igrejas(id),
  comprador_id    uuid not null references pessoas(id),
  origem          origem_pedido not null default 'online',
  status          status_pedido not null default 'pendente',
  valor_centavos  integer not null check (valor_centavos >= 0),
  vendedor_id     uuid references pessoas(id),  -- quem vendeu no balcão
  observacao      text,
  expira_em       timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index pedidos_igreja_status_idx on pedidos (igreja_id, status);
create trigger pedidos_updated_at before update on pedidos
  for each row execute function set_updated_at();

create table itens_pedido (
  id              uuid primary key default gen_random_uuid(),
  pedido_id       uuid not null references pedidos(id) on delete cascade,
  variacao_id     uuid not null references variacoes(id),
  quantidade      integer not null check (quantidade > 0),
  valor_unitario_centavos integer not null check (valor_unitario_centavos >= 0),
  entregue_em     timestamptz
);

create table inscricoes (
  id                uuid primary key default gen_random_uuid(),
  evento_id         uuid not null references eventos(id),
  pedido_id         uuid not null references pedidos(id) on delete cascade,
  pessoa_id         uuid not null references pessoas(id),
  lote_id           uuid references lotes(id),       -- null em importação sem lote conhecido
  tipo_ingresso_id  uuid not null references tipos_ingresso(id),
  valor_centavos    integer not null check (valor_centavos >= 0),
  status            status_inscricao not null default 'pendente',
  onibus_id         uuid references onibus(id),
  quarto_id         uuid references quartos(id),
  codigo            text not null unique default replace(gen_random_uuid()::text, '-', ''), -- vai no QR (sem depender do schema do pgcrypto)
  restricoes_alimentares text,
  camiseta          text,
  igreja_origem_id  uuid references igrejas(id),
  created_at        timestamptz not null default now()
);
-- Uma inscrição ativa por pessoa por evento
create unique index inscricoes_unica_ativa on inscricoes (evento_id, pessoa_id) where status <> 'cancelada';
create index inscricoes_evento_idx on inscricoes (evento_id, status);

create table autorizacoes_menor (
  inscricao_id      uuid primary key references inscricoes(id) on delete cascade,
  responsavel_nome  text not null,
  responsavel_cpf   text not null check (responsavel_cpf ~ '^\d{11}$'),
  responsavel_telefone text,
  parentesco        text not null,
  aceite_texto      text not null,       -- texto exato aceito (versão do termo)
  assinado_em       timestamptz not null default now(),
  ip                inet,
  documento_url     text                 -- termo em PDF/assinatura digital, se houver
);

-- ---------------------------------------------------------------------
-- Pagamentos
-- ---------------------------------------------------------------------
create table pagamentos (
  id                      uuid primary key default gen_random_uuid(),
  pedido_id               uuid not null references pedidos(id) on delete cascade,
  gateway                 text not null check (gateway in ('asaas', 'manual')),
  forma                   forma_pagamento not null,
  status                  status_pagamento not null default 'pendente',
  valor_centavos          integer not null check (valor_centavos >= 0),
  valor_liquido_centavos  integer,
  parcelas                smallint not null default 1,
  asaas_payment_id        text unique,
  asaas_installment_id    text,
  asaas_customer_id       text,
  invoice_url             text,
  pix_copia_cola          text,
  pix_qr_base64           text,
  vencimento              date,
  pago_em                 timestamptz,
  recebido_por            uuid references pessoas(id),  -- pagamento manual no balcão
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  check (gateway <> 'asaas' or asaas_payment_id is not null or asaas_installment_id is not null)
);
create index pagamentos_pedido_idx on pagamentos (pedido_id);
create index pagamentos_installment_idx on pagamentos (asaas_installment_id);
create trigger pagamentos_updated_at before update on pagamentos
  for each row execute function set_updated_at();

-- Cliente Asaas por pessoa (evita duplicar customers)
create table asaas_clientes (
  pessoa_id         uuid primary key references pessoas(id) on delete cascade,
  asaas_customer_id text not null unique
);

-- Todo webhook recebido fica gravado (auditoria + idempotência)
create table asaas_webhook_eventos (
  id              text primary key,        -- id do evento enviado pela Asaas
  evento          text not null,
  payment_id      text,
  payload         jsonb not null,
  recebido_em     timestamptz not null default now(),
  processado_em   timestamptz,
  erro            text
);

-- ---------------------------------------------------------------------
-- Check-in (idempotente: client_id gerado no celular permite fila offline)
-- ---------------------------------------------------------------------
create table checkins (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null unique,
  inscricao_id  uuid not null references inscricoes(id) on delete cascade,
  ponto         text not null default 'chegada', -- chegada, embarque:<onibus>, etc.
  feito_por     uuid references pessoas(id),
  feito_em      timestamptz not null default now(),
  sincronizado_em timestamptz not null default now()
);
create unique index checkins_um_por_ponto on checkins (inscricao_id, ponto);

-- =====================================================================
-- Regras de negócio no banco
-- =====================================================================

-- Lote vigente: dentro da janela e com vaga. Vira sozinho quando um esgota.
create or replace function lote_vigente(p_evento uuid, p_agora timestamptz default now())
returns lotes language sql stable as $$
  select l.* from lotes l
  where l.evento_id = p_evento
    and p_agora >= l.inicio and p_agora < l.fim
    and (l.vagas is null or l.vagas > (
      select count(*) from inscricoes i
      where i.lote_id = l.id and i.status <> 'cancelada'))
  order by l.ordem
  limit 1
$$;

-- Aplica a confirmação vinda do webhook (ou do balcão) de forma atômica.
create or replace function confirmar_pagamento(
  p_pagamento uuid, p_status status_pagamento, p_valor_liquido integer, p_pago_em timestamptz
) returns void language plpgsql security definer set search_path = public as $$
declare v_pedido uuid; v_total integer; v_pago integer;
begin
  update pagamentos
     set status = p_status,
         valor_liquido_centavos = coalesce(p_valor_liquido, valor_liquido_centavos),
         pago_em = coalesce(pago_em, p_pago_em)
   where id = p_pagamento
  returning pedido_id into v_pedido;

  if v_pedido is null then raise exception 'pagamento % não encontrado', p_pagamento; end if;

  select valor_centavos into v_total from pedidos where id = v_pedido for update;
  select coalesce(sum(valor_centavos), 0) into v_pago from pagamentos
   where pedido_id = v_pedido and status in ('confirmado', 'recebido');

  -- Parcelado no cartão: a primeira parcela confirmada já garante o ingresso
  if v_pago >= v_total or exists (
      select 1 from pagamentos where pedido_id = v_pedido
        and asaas_installment_id is not null and status in ('confirmado', 'recebido')) then
    update pedidos set status = 'pago' where id = v_pedido and status = 'pendente';
    update inscricoes set status = 'confirmada' where pedido_id = v_pedido and status = 'pendente';
  end if;
end $$;

create or replace function estornar_pedido(p_pedido uuid, p_status status_pedido)
returns void language plpgsql security definer set search_path = public as $$
begin
  update pedidos set status = p_status where id = p_pedido;
  update inscricoes set status = 'cancelada' where pedido_id = p_pedido;
end $$;

-- =====================================================================
-- RLS
-- =====================================================================
alter table eventos enable row level security;
alter table tipos_ingresso enable row level security;
alter table lotes enable row level security;
alter table precos enable row level security;
alter table onibus enable row level security;
alter table quartos enable row level security;
alter table produtos enable row level security;
alter table variacoes enable row level security;
alter table pedidos enable row level security;
alter table itens_pedido enable row level security;
alter table inscricoes enable row level security;
alter table autorizacoes_menor enable row level security;
alter table pagamentos enable row level security;
alter table asaas_clientes enable row level security;
alter table asaas_webhook_eventos enable row level security; -- só service role
alter table checkins enable row level security;

-- Público vê eventos publicados e suas opções
create policy eventos_publico on eventos for select using (status in ('publicado', 'encerrado'));
create policy eventos_equipe on eventos for all using (tem_papel(igreja_id, '{secretaria}'))
  with check (tem_papel(igreja_id, '{secretaria}'));

create or replace function evento_igreja(p_evento uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select igreja_id from eventos where id = p_evento
$$;

create policy tipos_publico on tipos_ingresso for select using (true);
create policy tipos_equipe on tipos_ingresso for all using (tem_papel(evento_igreja(evento_id), '{secretaria}'));
create policy lotes_publico on lotes for select using (true);
create policy lotes_equipe on lotes for all using (tem_papel(evento_igreja(evento_id), '{secretaria}'));
create policy precos_publico on precos for select using (true);
create policy precos_equipe on precos for all using (
  tem_papel(evento_igreja((select evento_id from lotes where id = lote_id)), '{secretaria}'));
create policy onibus_publico on onibus for select using (true);
create policy onibus_equipe on onibus for all using (tem_papel(evento_igreja(evento_id), '{secretaria}'));
create policy quartos_equipe on quartos for all using (tem_papel(evento_igreja(evento_id), '{secretaria,checkin}'));

create policy produtos_publico on produtos for select using (ativo);
create policy produtos_equipe on produtos for all using (tem_papel(igreja_id, '{vendedor}'));
create policy variacoes_publico on variacoes for select using (true);
create policy variacoes_equipe on variacoes for all using (
  tem_papel((select igreja_id from produtos where id = produto_id), '{vendedor}'));

create policy pedidos_proprio on pedidos for select using (comprador_id = minha_pessoa_id());
create policy pedidos_equipe on pedidos for all using (tem_papel(igreja_id, '{secretaria,financeiro,vendedor}'));

create policy itens_leitura on itens_pedido for select using (
  exists (select 1 from pedidos p where p.id = pedido_id
          and (p.comprador_id = minha_pessoa_id() or tem_papel(p.igreja_id, '{vendedor,financeiro}'))));

create policy inscricoes_propria on inscricoes for select using (
  pessoa_id = minha_pessoa_id()
  or exists (select 1 from responsaveis r where r.menor_id = pessoa_id and r.responsavel_id = minha_pessoa_id())
);
create policy inscricoes_equipe on inscricoes for all using (
  tem_papel(evento_igreja(evento_id), '{secretaria,checkin,vendedor}'));

create policy autorizacoes_equipe on autorizacoes_menor for select using (
  tem_papel(evento_igreja((select evento_id from inscricoes where id = inscricao_id)), '{secretaria,checkin}'));

create policy pagamentos_proprio on pagamentos for select using (
  exists (select 1 from pedidos p where p.id = pedido_id and p.comprador_id = minha_pessoa_id()));
create policy pagamentos_equipe on pagamentos for select using (
  exists (select 1 from pedidos p where p.id = pedido_id and tem_papel(p.igreja_id, '{financeiro,vendedor}')));

create policy checkins_equipe on checkins for all using (
  tem_papel(evento_igreja((select evento_id from inscricoes where id = inscricao_id)), '{checkin}'))
  with check (
  tem_papel(evento_igreja((select evento_id from inscricoes where id = inscricao_id)), '{checkin}'));

-- Painel ao vivo de check-in
alter publication supabase_realtime add table checkins;
