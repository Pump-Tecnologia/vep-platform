-- =====================================================================
-- Células: estrutura hierárquica (rede > supervisão > ...), células,
-- participantes, estudo da semana, encontros, presença e relatório,
-- acompanhamento de visitantes (consolidação).
--
-- A hierarquia acima da célula é uma árvore genérica (estruturas) para
-- servir qualquer modelo (rede/supervisão, G12, setor/área) sem migração.
-- Horários de encontro são locais (fuso da célula).
-- =====================================================================

create type status_celula as enum ('ativa', 'pausada', 'multiplicada', 'encerrada');
create type funcao_celula as enum ('lider', 'lider_treinamento', 'anfitriao', 'membro', 'frequentador');
create type status_encontro as enum ('previsto', 'realizado', 'cancelado');
create type status_acompanhamento as enum ('aberto', 'em_andamento', 'concluido', 'perdido');

-- ---------------------------------------------------------------------
-- Estrutura acima da célula (árvore). nivel é texto livre por organização:
-- 'rede', 'supervisao', 'setor', 'area'... responsavel = pastor de rede,
-- supervisor etc. Quem é responsável por um nó enxerga tudo abaixo dele.
-- ---------------------------------------------------------------------
create table estruturas (
  id              uuid primary key default gen_random_uuid(),
  igreja_id       uuid not null references igrejas(id),
  pai_id          uuid references estruturas(id),
  nivel           text not null,
  nome            text not null,
  publico         text,                      -- casais, jovens, mulheres...
  responsavel_id  uuid references pessoas(id),
  ativa           boolean not null default true,
  created_at      timestamptz not null default now(),
  check (pai_id is null or pai_id <> id)
);
create index estruturas_pai_idx on estruturas (pai_id);
create index estruturas_resp_idx on estruturas (responsavel_id);

create table celulas (
  id              uuid primary key default gen_random_uuid(),
  igreja_id       uuid not null references igrejas(id),
  estrutura_id    uuid references estruturas(id),
  nome            text not null,
  publico         text,                      -- herdado da rede por padrão
  sexo            sexo,                      -- solteiros e kids separam por sexo; null = misto
  idade_min       smallint check (idade_min is null or idade_min >= 0),
  idade_max       smallint check (idade_max is null or idade_max >= idade_min),
  dia_semana      smallint not null check (dia_semana between 0 and 6), -- 0 = domingo
  horario         time not null,
  duracao_min     smallint not null default 120 check (duracao_min between 30 and 600),
  fuso            text not null default 'America/Sao_Paulo',
  cep             text check (cep is null or cep ~ '^\d{8}$'),
  logradouro      text,
  numero          text,
  complemento     text,
  bairro          text,
  cidade          text,
  uf              char(2),
  latitude        numeric(9,6),
  longitude       numeric(9,6),
  endereco_publico boolean not null default false, -- mostra no mapa só o bairro se false
  status          status_celula not null default 'ativa',
  celula_mae_id   uuid references celulas(id),     -- origem por multiplicação
  inicio          date not null default current_date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index celulas_estrutura_idx on celulas (estrutura_id);
create index celulas_igreja_idx on celulas (igreja_id, status);
create trigger celulas_updated_at before update on celulas
  for each row execute function set_updated_at();

-- Histórico de participação: ate null = ativo. Uma pessoa ativa em uma célula só.
create table celula_participantes (
  id          uuid primary key default gen_random_uuid(),
  celula_id   uuid not null references celulas(id) on delete cascade,
  pessoa_id   uuid not null references pessoas(id) on delete cascade,
  funcao      funcao_celula not null default 'membro',
  desde       date not null default current_date,
  ate         date,
  check (ate is null or ate >= desde)
);
create unique index celula_participantes_ativo_uk on celula_participantes (pessoa_id) where ate is null;
create index celula_participantes_celula_idx on celula_participantes (celula_id) where ate is null;

-- Estudo da semana publicado pela igreja (vale para todas as células da igreja,
-- ou só para uma estrutura, ex.: estudo próprio da rede de jovens).
create table estudos (
  id            uuid primary key default gen_random_uuid(),
  igreja_id     uuid not null references igrejas(id),
  estrutura_id  uuid references estruturas(id),
  semana        date not null,        -- segunda-feira da semana
  titulo        text not null,
  texto         text,                 -- roteiro (markdown)
  arquivo_url   text,
  publicado     boolean not null default false,
  publicado_em  timestamptz,
  created_at    timestamptz not null default now(),
  check (extract(isodow from semana) = 1)
);

create or replace function estudos_publicado_em() returns trigger language plpgsql as $$
begin
  if new.publicado and (tg_op = 'INSERT' or not old.publicado) then new.publicado_em = now(); end if;
  return new;
end $$;
create trigger estudos_publicacao before insert or update on estudos
  for each row execute function estudos_publicado_em();
create unique index estudos_semana_uk on estudos (igreja_id, coalesce(estrutura_id, '00000000-0000-0000-0000-000000000000'::uuid), semana);

-- Cada ocorrência da célula. Gerada automaticamente (gerar_encontros) a partir
-- do dia/horário da célula; o líder pode remarcar ou cancelar.
create table encontros (
  id                uuid primary key default gen_random_uuid(),
  celula_id         uuid not null references celulas(id) on delete cascade,
  inicio            timestamptz not null,
  status            status_encontro not null default 'previsto',
  motivo_cancelamento text,
  local             text,              -- se diferente do endereço padrão
  anfitriao_id      uuid references pessoas(id),
  anfitriao_confirmado boolean not null default false,
  estudo_id         uuid references estudos(id),
  -- relatório
  relatorio_em      timestamptz,
  relatorio_por     uuid references pessoas(id),
  total_presentes   smallint,          -- preenchido do nominal; editável se só contagem
  total_visitantes  smallint,
  decisoes          smallint not null default 0,  -- conversões/reconciliações
  oferta_centavos   integer check (oferta_centavos is null or oferta_centavos >= 0),
  observacoes       text,
  foto_url          text,
  created_at        timestamptz not null default now(),
  unique (celula_id, inicio)
);
create index encontros_inicio_idx on encontros (inicio) where status = 'previsto';

create table presencas_encontro (
  encontro_id  uuid not null references encontros(id) on delete cascade,
  pessoa_id    uuid not null references pessoas(id) on delete cascade,
  presente     boolean not null default true,
  visitante    boolean not null default false,
  primary key (encontro_id, pessoa_id)
);
create index presencas_pessoa_idx on presencas_encontro (pessoa_id);

-- Consolidação: visitante (ou membro afastado) com responsável e prazo.
create table acompanhamentos (
  id              uuid primary key default gen_random_uuid(),
  igreja_id       uuid not null references igrejas(id),
  pessoa_id       uuid not null references pessoas(id) on delete cascade,
  celula_id       uuid references celulas(id),
  encontro_id     uuid references encontros(id),
  responsavel_id  uuid references pessoas(id),
  motivo          text not null default 'visitante', -- visitante | interesse (busca de célula) | faltas | decisao
  status          status_acompanhamento not null default 'aberto',
  prazo           timestamptz not null default now() + interval '24 hours',
  ultimo_contato  timestamptz,
  notas           text,
  created_at      timestamptz not null default now()
);
create index acompanhamentos_resp_idx on acompanhamentos (responsavel_id, status);
create unique index acompanhamentos_aberto_uk on acompanhamentos (pessoa_id, motivo)
  where status in ('aberto', 'em_andamento');

-- Trilha de crescimento (ex.: Encontro com Deus > Discipulado GUI (módulos
-- por livro) > Escola de células > Escola de pastores / outro ministério).
-- Etapas configuráveis por igreja; etapa pode ter sub-etapas (módulos).
create table trilha_etapas (
  id          uuid primary key default gen_random_uuid(),
  igreja_id   uuid not null references igrejas(id),
  pai_id      uuid references trilha_etapas(id),
  nome        text not null,
  ordem       smallint not null,
  descricao   text,
  ativa       boolean not null default true
);
create index trilha_etapas_igreja_idx on trilha_etapas (igreja_id, ordem);

create table pessoa_trilha (
  pessoa_id     uuid not null references pessoas(id) on delete cascade,
  etapa_id      uuid not null references trilha_etapas(id) on delete cascade,
  iniciada_em   date,
  concluida_em  date,
  responsavel_id uuid references pessoas(id),   -- discipulador, professor...
  observacao    text,
  primary key (pessoa_id, etapa_id)
);

-- ---------------------------------------------------------------------
-- Helpers de escopo
-- ---------------------------------------------------------------------
-- Todos os nós de estrutura que a pessoa logada lidera, com descendentes.
create or replace function minhas_estruturas() returns setof uuid
language sql stable security definer set search_path = public as $$
  with recursive arvore as (
    select e.id from estruturas e where e.responsavel_id = minha_pessoa_id()
    union
    select f.id from estruturas f join arvore a on f.pai_id = a.id
  )
  select id from arvore
$$;

create or replace function celula_igreja(p_celula uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select igreja_id from celulas where id = p_celula
$$;

-- Líder/treinamento/anfitrião ativo da célula
create or replace function lidera_celula(p_celula uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from celula_participantes cp
    where cp.celula_id = p_celula and cp.pessoa_id = minha_pessoa_id()
      and cp.ate is null and cp.funcao in ('lider', 'lider_treinamento', 'anfitriao')
  )
$$;

-- Supervisor/pastor acima da célula, ou admin/secretaria da igreja
create or replace function supervisiona_celula(p_celula uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from celulas c where c.id = p_celula
                 and c.estrutura_id in (select minhas_estruturas()))
      or tem_papel(celula_igreja(p_celula), '{secretaria}')
$$;

create or replace function participa_celula(p_celula uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from celula_participantes cp
                 where cp.celula_id = p_celula and cp.pessoa_id = minha_pessoa_id() and cp.ate is null)
$$;

-- ---------------------------------------------------------------------
-- Geração de encontros: cria os previstos dos próximos N dias para cada
-- célula ativa. Idempotente (unique celula_id, inicio).
-- ---------------------------------------------------------------------
create or replace function gerar_encontros(p_dias integer default 21) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into encontros (celula_id, inicio, estudo_id)
  select c.id,
         (d::date + c.horario) at time zone c.fuso,
         (select es.id from estudos es
           where es.igreja_id = c.igreja_id and es.publicado
             and es.semana = date_trunc('week', d)::date
             and (es.estrutura_id is null or es.estrutura_id = c.estrutura_id)
           order by es.estrutura_id nulls last limit 1)
  from celulas c
  cross join generate_series(current_date, current_date + p_dias, interval '1 day') d
  where c.status = 'ativa'
    and extract(dow from d) = c.dia_semana
    and (d::date + c.horario) at time zone c.fuso > now()
  on conflict (celula_id, inicio) do nothing;
  get diagnostics n = row_count;

  -- estudo publicado depois da geração: vincula aos encontros ainda sem estudo
  update encontros en set estudo_id = es.id
  from celulas c, estudos es
  where en.celula_id = c.id and en.estudo_id is null and en.status = 'previsto'
    and es.igreja_id = c.igreja_id and es.publicado
    and es.semana = date_trunc('week', en.inicio at time zone c.fuso)::date
    and (es.estrutura_id is null or es.estrutura_id = c.estrutura_id);
  return n;
end $$;

-- Ao mudar dia/horário da célula, remove os previstos futuros sem relatório
-- para serem regerados no novo horário.
create or replace function celulas_horario_mudou() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.dia_semana, new.horario, new.fuso) is distinct from (old.dia_semana, old.horario, old.fuso)
     or new.status <> 'ativa' then
    delete from encontros
    where celula_id = new.id and status = 'previsto' and relatorio_em is null and inicio > now();
  end if;
  return new;
end $$;
create trigger celulas_horario after update on celulas
  for each row execute function celulas_horario_mudou();

-- ---------------------------------------------------------------------
-- Relatório: uma chamada salva presença nominal + visitantes novos.
-- p_presentes: ids de participantes presentes.
-- p_visitantes: [{"nome": "...", "telefone": "..."}] (cria pessoa + vínculo
-- visitante + participante 'frequentador' + acompanhamento de 24h).
-- ---------------------------------------------------------------------
create or replace function enviar_relatorio(
  p_encontro uuid,
  p_presentes uuid[],
  p_visitantes jsonb default '[]',
  p_decisoes smallint default 0,
  p_oferta_centavos integer default null,
  p_observacoes text default null,
  p_foto_url text default null,
  p_autor uuid default null       -- usado quando chamado pelo servidor (service role)
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_celula celulas%rowtype;
  v_enc encontros%rowtype;
  v_visit jsonb;
  v_pessoa uuid;
  v_lider uuid;
  v_tel text;
  v_qtd_visit integer := 0;
begin
  select * into v_enc from encontros where id = p_encontro for update;
  if not found then raise exception 'encontro inexistente'; end if;
  select * into v_celula from celulas where id = v_enc.celula_id;
  if not (lidera_celula(v_celula.id) or supervisiona_celula(v_celula.id)
          or auth.role() = 'service_role') then
    raise exception 'sem permissão para esta célula' using errcode = '42501';
  end if;
  if v_enc.inicio > now() then raise exception 'encontro ainda não aconteceu'; end if;
  if v_enc.status = 'cancelado' then raise exception 'encontro cancelado'; end if;

  select pessoa_id into v_lider from celula_participantes
   where celula_id = v_celula.id and funcao = 'lider' and ate is null limit 1;

  delete from presencas_encontro where encontro_id = p_encontro;
  insert into presencas_encontro (encontro_id, pessoa_id, presente)
  select p_encontro, cp.pessoa_id, cp.pessoa_id = any (coalesce(p_presentes, '{}'))
  from celula_participantes cp
  where cp.celula_id = v_celula.id and cp.ate is null;

  for v_visit in select * from jsonb_array_elements(coalesce(p_visitantes, '[]')) loop
    v_tel := nullif(regexp_replace(coalesce(v_visit->>'telefone', ''), '\D', '', 'g'), '');
    v_pessoa := null;
    if v_tel is not null then
      select id into v_pessoa from pessoas where telefone = v_tel limit 1;
    end if;
    if v_pessoa is null then
      insert into pessoas (nome, telefone) values (trim(v_visit->>'nome'), v_tel) returning id into v_pessoa;
    end if;
    insert into presencas_encontro (encontro_id, pessoa_id, presente, visitante)
      values (p_encontro, v_pessoa, true, true)
      on conflict (encontro_id, pessoa_id) do update set presente = true, visitante = true;
    -- Membro de outra célula só está visitando: conta presença, não vira
    -- frequentador nem entra na consolidação.
    if not exists (select 1 from celula_participantes where pessoa_id = v_pessoa and ate is null) then
      insert into vinculos (pessoa_id, igreja_id, status) values (v_pessoa, v_celula.igreja_id, 'visitante')
        on conflict do nothing;
      insert into celula_participantes (celula_id, pessoa_id, funcao) values (v_celula.id, v_pessoa, 'frequentador');
      insert into acompanhamentos (igreja_id, pessoa_id, celula_id, encontro_id, responsavel_id, motivo)
        values (v_celula.igreja_id, v_pessoa, v_celula.id, p_encontro, v_lider, 'visitante')
        on conflict do nothing;
    end if;
    v_qtd_visit := v_qtd_visit + 1;
  end loop;

  update encontros set
    status = 'realizado',
    relatorio_em = now(),
    relatorio_por = coalesce(minha_pessoa_id(), p_autor),
    total_presentes = (select count(*) from presencas_encontro where encontro_id = p_encontro and presente),
    total_visitantes = (select count(*) from presencas_encontro where encontro_id = p_encontro and visitante),
    decisoes = coalesce(p_decisoes, 0),
    oferta_centavos = p_oferta_centavos,
    observacoes = p_observacoes,
    foto_url = coalesce(p_foto_url, foto_url)
  where id = p_encontro;
end $$;

-- ---------------------------------------------------------------------
-- Indicadores por célula (últimas 8 semanas)
-- ---------------------------------------------------------------------
create or replace view celulas_indicadores with (security_invoker = true) as
select
  c.id as celula_id,
  c.igreja_id,
  c.estrutura_id,
  c.nome,
  (select count(*) from celula_participantes cp where cp.celula_id = c.id and cp.ate is null
     and cp.funcao <> 'frequentador') as membros,
  (select count(*) from celula_participantes cp where cp.celula_id = c.id and cp.ate is null
     and cp.funcao = 'frequentador') as frequentadores,
  round(avg(e.total_presentes) filter (where e.status = 'realizado'), 1) as media_presentes,
  sum(e.total_visitantes) filter (where e.status = 'realizado') as visitantes_8s,
  sum(e.decisoes) filter (where e.status = 'realizado') as decisoes_8s,
  count(*) filter (where e.status = 'previsto' and e.inicio < now() - interval '12 hours') as relatorios_atrasados,
  max(e.inicio) filter (where e.status = 'realizado') as ultimo_encontro
from celulas c
left join encontros e on e.celula_id = c.id and e.inicio > now() - interval '56 days'
where c.status = 'ativa'
group by c.id;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table estruturas enable row level security;
alter table celulas enable row level security;
alter table celula_participantes enable row level security;
alter table estudos enable row level security;
alter table encontros enable row level security;
alter table presencas_encontro enable row level security;
alter table acompanhamentos enable row level security;
alter table trilha_etapas enable row level security;
alter table pessoa_trilha enable row level security;

create policy trilha_etapas_leitura on trilha_etapas for select using (ativa);
create policy trilha_etapas_admin on trilha_etapas for all using (tem_papel(igreja_id, '{secretaria}'))
  with check (tem_papel(igreja_id, '{secretaria}'));
-- Quem lidera/supervisiona a célula atual da pessoa acompanha a trilha dela
create or replace function acompanha_pessoa(p_pessoa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_pessoa = minha_pessoa_id() or exists (
    select 1 from celula_participantes cp where cp.pessoa_id = p_pessoa and cp.ate is null
      and (lidera_celula(cp.celula_id) or supervisiona_celula(cp.celula_id)))
$$;
create policy pessoa_trilha_leitura on pessoa_trilha for select using (
  acompanha_pessoa(pessoa_id) or responsavel_id = minha_pessoa_id()
);
create policy pessoa_trilha_escrita on pessoa_trilha for all using (
  (acompanha_pessoa(pessoa_id) and pessoa_id <> minha_pessoa_id()) or responsavel_id = minha_pessoa_id()
) with check ((acompanha_pessoa(pessoa_id) and pessoa_id <> minha_pessoa_id()) or responsavel_id = minha_pessoa_id());

create policy estruturas_leitura on estruturas for select using (
  id in (select minhas_estruturas()) or tem_papel(igreja_id, '{secretaria}')
);
create policy estruturas_admin on estruturas for all using (tem_papel(igreja_id, '{secretaria}'))
  with check (tem_papel(igreja_id, '{secretaria}'));

-- Células ativas são visíveis a todos (mapa/busca de célula); endereço exato
-- é protegido na camada de API pelo campo endereco_publico.
create policy celulas_leitura on celulas for select using (status = 'ativa' or supervisiona_celula(id) or lidera_celula(id));
create policy celulas_lider_upd on celulas for update using (lidera_celula(id) or supervisiona_celula(id));
create policy celulas_admin on celulas for insert with check (
  tem_papel(igreja_id, '{secretaria}') or estrutura_id in (select minhas_estruturas())
);

create policy participantes_leitura on celula_participantes for select using (
  pessoa_id = minha_pessoa_id() or participa_celula(celula_id) or supervisiona_celula(celula_id)
);
create policy participantes_escrita on celula_participantes for all
  using (lidera_celula(celula_id) or supervisiona_celula(celula_id))
  with check (lidera_celula(celula_id) or supervisiona_celula(celula_id));

create policy estudos_leitura on estudos for select using (
  publicado or tem_papel(igreja_id, '{secretaria}')
);
create policy estudos_escrita on estudos for all using (
  tem_papel(igreja_id, '{secretaria}') or estrutura_id in (select minhas_estruturas())
) with check (tem_papel(igreja_id, '{secretaria}') or estrutura_id in (select minhas_estruturas()));

create policy encontros_leitura on encontros for select using (
  participa_celula(celula_id) or supervisiona_celula(celula_id)
);
create policy encontros_escrita on encontros for update using (
  lidera_celula(celula_id) or supervisiona_celula(celula_id)
);

create policy presencas_leitura on presencas_encontro for select using (
  pessoa_id = minha_pessoa_id() or exists (
    select 1 from encontros e where e.id = encontro_id
      and (lidera_celula(e.celula_id) or supervisiona_celula(e.celula_id)))
);

create policy acompanhamentos_leitura on acompanhamentos for select using (
  responsavel_id = minha_pessoa_id() or (celula_id is not null and supervisiona_celula(celula_id))
  or tem_papel(igreja_id, '{secretaria}')
);
create policy acompanhamentos_upd on acompanhamentos for update using (
  responsavel_id = minha_pessoa_id() or (celula_id is not null and supervisiona_celula(celula_id))
  or tem_papel(igreja_id, '{secretaria}')
);
