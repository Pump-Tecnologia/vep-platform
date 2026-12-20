-- =====================================================================
-- Núcleo multi-tenant: organizações > igrejas, pessoas, vínculos e papéis
-- Organização = cliente do produto (ex.: Vida e Paz Church), com sua marca.
-- Igreja = sede ou filial dentro da organização.
-- Toda tabela de negócio carrega igreja_id (direta ou via evento/pedido).
-- =====================================================================

create extension if not exists pgcrypto;
create extension if not exists citext;

create type status_vinculo as enum ('visitante', 'frequentador', 'membro');
create type papel_igreja as enum ('admin', 'secretaria', 'financeiro', 'vendedor', 'checkin');
create type sexo as enum ('M', 'F');

create table organizacoes (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null,
  slug            text not null unique check (slug ~ '^[a-z0-9-]+$'),
  logo_url        text,
  cor_primaria    text check (cor_primaria is null or cor_primaria ~ '^#[0-9a-fA-F]{6}$'),
  dominio         text unique,              -- domínio próprio opcional (white label)
  ativa           boolean not null default true,
  created_at      timestamptz not null default now()
);

create table igrejas (
  id              uuid primary key default gen_random_uuid(),
  organizacao_id  uuid not null references organizacoes(id),
  nome            text not null,
  slug            text not null unique check (slug ~ '^[a-z0-9-]+$'),
  cidade          text,
  uf              char(2),
  sede_id         uuid references igrejas(id), -- null = é a sede
  ativa           boolean not null default true,
  created_at      timestamptz not null default now()
);

create table pessoas (
  id              uuid primary key default gen_random_uuid(),
  auth_user_id    uuid unique references auth.users(id) on delete set null,
  nome            text not null,
  cpf             text unique check (cpf is null or cpf ~ '^\d{11}$'),
  email           citext,
  telefone        text check (telefone is null or telefone ~ '^\d{10,13}$'),
  data_nascimento date,
  sexo            sexo,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index pessoas_telefone_idx on pessoas (telefone);
create index pessoas_nome_idx on pessoas using gin (to_tsvector('portuguese', nome));

-- Pessoa pode frequentar mais de uma igreja da rede
create table vinculos (
  pessoa_id       uuid not null references pessoas(id) on delete cascade,
  igreja_id       uuid not null references igrejas(id) on delete cascade,
  status          status_vinculo not null default 'visitante',
  desde           date not null default current_date,
  primary key (pessoa_id, igreja_id)
);

create table papeis (
  pessoa_id       uuid not null references pessoas(id) on delete cascade,
  igreja_id       uuid not null references igrejas(id) on delete cascade,
  papel           papel_igreja not null,
  primary key (pessoa_id, igreja_id, papel)
);

-- Pais/responsáveis (autorização de menores, check-in de família)
create table responsaveis (
  menor_id        uuid not null references pessoas(id) on delete cascade,
  responsavel_id  uuid not null references pessoas(id) on delete cascade,
  parentesco      text not null default 'responsável',
  primary key (menor_id, responsavel_id),
  check (menor_id <> responsavel_id)
);

-- ---------------------------------------------------------------------
-- Helpers de autorização (usados nas policies de RLS)
-- ---------------------------------------------------------------------
create or replace function minha_pessoa_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from pessoas where auth_user_id = auth.uid()
$$;

create or replace function tem_papel(p_igreja uuid, p_papeis papel_igreja[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from papeis pa
    join pessoas pe on pe.id = pa.pessoa_id
    where pe.auth_user_id = auth.uid()
      and pa.igreja_id = p_igreja
      and (pa.papel = 'admin' or pa.papel = any (p_papeis))
  )
$$;

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger pessoas_updated_at before update on pessoas
  for each row execute function set_updated_at();

alter table organizacoes enable row level security;
alter table igrejas enable row level security;
alter table pessoas enable row level security;
alter table vinculos enable row level security;
alter table papeis enable row level security;
alter table responsaveis enable row level security;

create policy organizacoes_leitura on organizacoes for select using (ativa);
create policy igrejas_leitura on igrejas for select using (ativa);
create policy igrejas_admin on igrejas for update using (tem_papel(id, '{}'));

create policy pessoas_propria on pessoas for select using (auth_user_id = auth.uid());
create policy pessoas_propria_upd on pessoas for update using (auth_user_id = auth.uid());
create policy pessoas_equipe on pessoas for select using (
  exists (select 1 from vinculos v where v.pessoa_id = pessoas.id
          and tem_papel(v.igreja_id, '{secretaria,financeiro,vendedor,checkin}'))
);
create policy pessoas_secretaria_upd on pessoas for update using (
  exists (select 1 from vinculos v where v.pessoa_id = pessoas.id
          and tem_papel(v.igreja_id, '{secretaria}'))
);

create policy vinculos_leitura on vinculos for select using (
  pessoa_id = minha_pessoa_id() or tem_papel(igreja_id, '{secretaria,financeiro,vendedor,checkin}')
);
create policy vinculos_escrita on vinculos for all using (tem_papel(igreja_id, '{secretaria}'))
  with check (tem_papel(igreja_id, '{secretaria}'));

create policy papeis_leitura on papeis for select using (
  pessoa_id = minha_pessoa_id() or tem_papel(igreja_id, '{}')
);
create policy papeis_admin on papeis for all using (tem_papel(igreja_id, '{}'))
  with check (tem_papel(igreja_id, '{}'));

create policy responsaveis_leitura on responsaveis for select using (
  menor_id = minha_pessoa_id() or responsavel_id = minha_pessoa_id()
);
