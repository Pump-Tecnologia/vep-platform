-- =====================================================================
-- Ministérios (genérico): membros, funções, agenda, escalas, trocas,
-- indisponibilidade e presença. Primeiro ministério: Louvor, que usa
-- também o banco de músicas e o repertório (tabelas no fim do arquivo).
--
-- Liderança do ministério NÃO usa papel_igreja: vem de
-- ministerio_membros.funcao ('lider' | 'auxiliar'). Admin da igreja vê tudo.
-- =====================================================================

create type funcao_ministerio as enum ('lider', 'auxiliar', 'membro');
create type status_membro_ministerio as enum ('em_teste', 'ativo', 'afastado', 'saiu');
create type tipo_compromisso as enum ('culto', 'ensaio', 'evento', 'outro');
create type status_escala as enum ('rascunho', 'publicada');
create type status_convocacao as enum ('pendente', 'confirmado', 'recusado');
create type status_troca as enum ('aguardando_substituto', 'aguardando_lider', 'aprovada', 'recusada', 'cancelada');
create type status_repertorio as enum ('rascunho', 'enviado', 'aprovado');

create table ministerios (
  id                uuid primary key default gen_random_uuid(),
  igreja_id         uuid not null references igrejas(id),
  nome              text not null,
  slug              text not null check (slug ~ '^[a-z0-9-]+$'),
  descricao         text,
  cor               text check (cor is null or cor ~ '^#[0-9a-fA-F]{6}$'),
  usa_repertorio    boolean not null default false,   -- liga músicas/repertório (Louvor)
  max_escalas_mes   smallint not null default 4 check (max_escalas_mes between 1 and 31),
  dia_fechamento    smallint not null default 25 check (dia_fechamento between 1 and 28), -- escala do mês seguinte
  ativo             boolean not null default true,
  created_at        timestamptz not null default now(),
  unique (igreja_id, slug)
);

-- Ex.: Ministro, Back vocal, Violão, Bateria, Som, Projeção
create table ministerio_funcoes (
  id              uuid primary key default gen_random_uuid(),
  ministerio_id   uuid not null references ministerios(id) on delete cascade,
  nome            text not null,
  ordem           smallint not null default 0,
  vagas_padrao    smallint not null default 1 check (vagas_padrao between 0 and 20),
  ativa           boolean not null default true,
  unique (ministerio_id, nome)
);

create table ministerio_membros (
  ministerio_id   uuid not null references ministerios(id) on delete cascade,
  pessoa_id       uuid not null references pessoas(id) on delete cascade,
  funcao          funcao_ministerio not null default 'membro',
  status          status_membro_ministerio not null default 'em_teste',
  desde           date not null default current_date,
  observacoes     text,
  primary key (ministerio_id, pessoa_id)
);
create index ministerio_membros_pessoa_idx on ministerio_membros (pessoa_id);

-- O que cada membro sabe fazer (pode ter várias)
create table membro_funcoes (
  ministerio_id   uuid not null,
  pessoa_id       uuid not null references pessoas(id) on delete cascade,
  funcao_id       uuid not null references ministerio_funcoes(id) on delete cascade,
  principal       boolean not null default false,
  primary key (pessoa_id, funcao_id),
  foreign key (ministerio_id, pessoa_id) references ministerio_membros(ministerio_id, pessoa_id) on delete cascade
);

-- Agenda recorrente: "Culto domingo 19h", "Ensaio sábado 16h"
create table agenda_modelos (
  id              uuid primary key default gen_random_uuid(),
  ministerio_id   uuid not null references ministerios(id) on delete cascade,
  tipo            tipo_compromisso not null,
  titulo          text not null,
  dia_semana      smallint not null check (dia_semana between 0 and 6), -- 0 = domingo
  horario         time not null,
  duracao_min     smallint not null default 120 check (duracao_min > 0),
  fuso            text not null default 'America/Sao_Paulo',
  local           text,
  ativo           boolean not null default true
);

-- Cada ocorrência (culto, ensaio, evento). Gerada pelos modelos ou avulsa.
create table compromissos (
  id                 uuid primary key default gen_random_uuid(),
  ministerio_id      uuid not null references ministerios(id) on delete cascade,
  modelo_id          uuid references agenda_modelos(id) on delete set null,
  tipo               tipo_compromisso not null,
  titulo             text not null,
  inicio             timestamptz not null,
  fim                timestamptz not null,
  local              text,
  evento_id          uuid references eventos(id) on delete set null,  -- Power Camp etc.
  ensaio_para_id     uuid references compromissos(id) on delete set null, -- ensaio de qual culto
  escala_status      status_escala not null default 'rascunho',
  escala_publicada_em timestamptz,
  repertorio_status  status_repertorio not null default 'rascunho',
  repertorio_enviado_em timestamptz,
  repertorio_aprovado_em timestamptz,
  cancelado          boolean not null default false,
  observacoes        text,
  created_at         timestamptz not null default now(),
  check (fim > inicio),
  unique (modelo_id, inicio)
);
create index compromissos_min_inicio_idx on compromissos (ministerio_id, inicio);

-- Quem foi escalado, em qual função. Regra: 1 função por pessoa por compromisso.
create table escalas (
  id              uuid primary key default gen_random_uuid(),
  compromisso_id  uuid not null references compromissos(id) on delete cascade,
  funcao_id       uuid not null references ministerio_funcoes(id),
  pessoa_id       uuid not null references pessoas(id) on delete cascade,
  status          status_convocacao not null default 'pendente',
  respondida_em   timestamptz,
  motivo_recusa   text,
  sugerida        boolean not null default false,  -- veio do preenchimento automático
  created_at      timestamptz not null default now(),
  unique (compromisso_id, pessoa_id)
);
create index escalas_pessoa_idx on escalas (pessoa_id);

create table trocas (
  id              uuid primary key default gen_random_uuid(),
  escala_id       uuid not null references escalas(id) on delete cascade,
  solicitante_id  uuid not null references pessoas(id) on delete cascade,
  substituto_id   uuid not null references pessoas(id) on delete cascade,
  status          status_troca not null default 'aguardando_substituto',
  motivo          text,
  decidida_por    uuid references pessoas(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (solicitante_id <> substituto_id)
);
create unique index trocas_uma_aberta on trocas (escala_id)
  where status in ('aguardando_substituto', 'aguardando_lider');
create trigger trocas_updated_at before update on trocas for each row execute function set_updated_at();

-- ministerio_id null = vale para todos os ministérios da pessoa
create table indisponibilidades (
  id              uuid primary key default gen_random_uuid(),
  pessoa_id       uuid not null references pessoas(id) on delete cascade,
  ministerio_id   uuid references ministerios(id) on delete cascade,
  de              date not null,
  ate             date not null,
  motivo          text,
  created_at      timestamptz not null default now(),
  check (ate >= de)
);
create index indisponibilidades_pessoa_idx on indisponibilidades (pessoa_id, de, ate);

-- Presença em ensaio (e em culto, se quiser)
create table presencas_compromisso (
  compromisso_id  uuid not null references compromissos(id) on delete cascade,
  pessoa_id       uuid not null references pessoas(id) on delete cascade,
  presente        boolean not null,
  justificativa   text,
  registrada_por  uuid references pessoas(id),
  registrada_em   timestamptz not null default now(),
  primary key (compromisso_id, pessoa_id)
);

-- ---------------------------------------------------------------------
-- Louvor: banco de músicas e repertório
-- ---------------------------------------------------------------------
create table musicas (
  id              uuid primary key default gen_random_uuid(),
  ministerio_id   uuid not null references ministerios(id) on delete cascade,
  titulo          text not null,
  artista         text,
  tom_original    text check (tom_original is null or tom_original ~ '^[A-G](#|b)?m?$'),
  bpm             smallint check (bpm is null or bpm between 30 and 260),
  link_cifra      text check (link_cifra is null or link_cifra ~ '^https://'),
  link_video      text check (link_video is null or link_video ~ '^https://'),
  tags            text[] not null default '{}',
  ativa           boolean not null default true,
  created_at      timestamptz not null default now()
);
create index musicas_busca_idx on musicas using gin (to_tsvector('portuguese', titulo || ' ' || coalesce(artista, '')));

-- Tom que cada ministro canta
create table musica_tons (
  musica_id   uuid not null references musicas(id) on delete cascade,
  pessoa_id   uuid not null references pessoas(id) on delete cascade,
  tom         text not null check (tom ~ '^[A-G](#|b)?m?$'),
  primary key (musica_id, pessoa_id)
);

create table repertorio_itens (
  id              uuid primary key default gen_random_uuid(),
  compromisso_id  uuid not null references compromissos(id) on delete cascade,
  musica_id       uuid not null references musicas(id),
  ordem           smallint not null,
  tom             text check (tom is null or tom ~ '^[A-G](#|b)?m?$'),
  ministro_id     uuid references pessoas(id),
  observacao      text,
  unique (compromisso_id, ordem) deferrable initially deferred
);

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------

-- Líder/auxiliar do ministério ou admin da igreja
create or replace function lidera_ministerio(p_pessoa uuid, p_ministerio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from ministerio_membros mm
    where mm.ministerio_id = p_ministerio and mm.pessoa_id = p_pessoa
      and mm.funcao in ('lider', 'auxiliar') and mm.status = 'ativo'
  ) or exists (
    select 1 from ministerios m join papeis pa on pa.igreja_id = m.igreja_id
    where m.id = p_ministerio and pa.pessoa_id = p_pessoa and pa.papel = 'admin'
  )
$$;

create or replace function indisponivel(p_pessoa uuid, p_ministerio uuid, p_dia date) returns boolean
language sql stable set search_path = public as $$
  select exists (
    select 1 from indisponibilidades i
    where i.pessoa_id = p_pessoa and p_dia between i.de and i.ate
      and (i.ministerio_id is null or i.ministerio_id = p_ministerio)
  )
$$;

-- Gera compromissos dos modelos para os próximos p_dias (idempotente)
create or replace function gerar_compromissos(p_dias integer default 45) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into compromissos (ministerio_id, modelo_id, tipo, titulo, inicio, fim, local)
  select m.ministerio_id, m.id, m.tipo, m.titulo,
         (d::date + m.horario) at time zone m.fuso,
         ((d::date + m.horario) at time zone m.fuso) + make_interval(mins => m.duracao_min),
         m.local
  from agenda_modelos m
  join ministerios mi on mi.id = m.ministerio_id and mi.ativo
  cross join generate_series(current_date, current_date + p_dias, interval '1 day') d
  where m.ativo and extract(dow from d) = m.dia_semana
    and (d::date + m.horario) at time zone m.fuso > now()
  on conflict (modelo_id, inicio) do nothing;
  get diagnostics n = row_count;

  -- Liga cada ensaio gerado ao próximo culto/evento do mesmo ministério
  update compromissos e set ensaio_para_id = (
    select c.id from compromissos c
    where c.ministerio_id = e.ministerio_id and c.tipo in ('culto', 'evento')
      and c.inicio > e.inicio and not c.cancelado
    order by c.inicio limit 1)
  where e.tipo = 'ensaio' and e.modelo_id is not null and e.ensaio_para_id is null and e.inicio > now();
  return n;
end $$;

-- Preenche as vagas vazias de um compromisso em rascunho por rodízio:
-- quem menos tocou nos últimos 60 dias primeiro, respeitando indisponibilidade,
-- limite mensal, 1 função por compromisso e status 'ativo'.
create or replace function sugerir_escala(p_compromisso uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  c compromissos;
  mi ministerios;
  f record;
  v_falta integer;
  v_pessoa uuid;
  n integer := 0;
  v_dia date;
begin
  select * into c from compromissos where id = p_compromisso for update;
  if c.id is null or c.escala_status <> 'rascunho' or c.cancelado then return 0; end if;
  select * into mi from ministerios where id = c.ministerio_id;
  v_dia := (c.inicio at time zone 'America/Sao_Paulo')::date;

  for f in
    select fu.id, fu.vagas_padrao from ministerio_funcoes fu
    where fu.ministerio_id = c.ministerio_id and fu.ativa order by fu.ordem
  loop
    select f.vagas_padrao - count(*) into v_falta from escalas e
      where e.compromisso_id = c.id and e.funcao_id = f.id and e.status <> 'recusado';
    while v_falta > 0 loop
      select mf.pessoa_id into v_pessoa
      from membro_funcoes mf
      join ministerio_membros mm on mm.ministerio_id = mf.ministerio_id and mm.pessoa_id = mf.pessoa_id
      where mf.funcao_id = f.id and mm.status = 'ativo'
        and not indisponivel(mf.pessoa_id, c.ministerio_id, v_dia)
        and not exists (select 1 from escalas e where e.compromisso_id = c.id and e.pessoa_id = mf.pessoa_id)
        and (select count(*) from escalas e join compromissos c2 on c2.id = e.compromisso_id
             where e.pessoa_id = mf.pessoa_id and c2.ministerio_id = c.ministerio_id
               and e.status <> 'recusado' and not c2.cancelado
               and date_trunc('month', c2.inicio) = date_trunc('month', c.inicio)) < mi.max_escalas_mes
      order by
        (select count(*) from escalas e join compromissos c2 on c2.id = e.compromisso_id
          where e.pessoa_id = mf.pessoa_id and c2.ministerio_id = c.ministerio_id
            and e.status <> 'recusado' and c2.inicio between c.inicio - interval '60 days' and c.inicio + interval '30 days'),
        mf.principal desc,
        random()
      limit 1;
      exit when v_pessoa is null;
      insert into escalas (compromisso_id, funcao_id, pessoa_id, sugerida) values (c.id, f.id, v_pessoa, true);
      n := n + 1;
      v_falta := v_falta - 1;
      v_pessoa := null;
    end loop;
  end loop;
  return n;
end $$;

-- Troca aprovada: substituto assume a vaga como confirmado
create or replace function aplicar_troca(p_troca uuid, p_lider uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t trocas;
begin
  select * into t from trocas where id = p_troca and status = 'aguardando_lider' for update;
  if t.id is null then raise exception 'Troca não está aguardando aprovação.'; end if;
  update escalas set pessoa_id = t.substituto_id, status = 'confirmado', respondida_em = now(),
                     motivo_recusa = null, sugerida = false
   where id = t.escala_id;
  update trocas set status = 'aprovada', decidida_por = p_lider where id = t.id;
end $$;

-- ---------------------------------------------------------------------
-- RLS: o app usa service role nas server actions (checando acesso em
-- src/lib/ministerios/acesso.ts); as policies abaixo cobrem o acesso direto.
-- ---------------------------------------------------------------------
alter table ministerios enable row level security;
alter table ministerio_funcoes enable row level security;
alter table ministerio_membros enable row level security;
alter table membro_funcoes enable row level security;
alter table agenda_modelos enable row level security;
alter table compromissos enable row level security;
alter table escalas enable row level security;
alter table trocas enable row level security;
alter table indisponibilidades enable row level security;
alter table presencas_compromisso enable row level security;
alter table musicas enable row level security;
alter table musica_tons enable row level security;
alter table repertorio_itens enable row level security;

create or replace function participa_ministerio(p_ministerio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from ministerio_membros where ministerio_id = p_ministerio
                 and pessoa_id = minha_pessoa_id() and status <> 'saiu')
      or lidera_ministerio(minha_pessoa_id(), p_ministerio)
$$;

create policy ministerios_leitura on ministerios for select using (ativo);
create policy ministerios_lider on ministerios for update using (lidera_ministerio(minha_pessoa_id(), id));
create policy funcoes_leitura on ministerio_funcoes for select using (participa_ministerio(ministerio_id));
create policy funcoes_lider on ministerio_funcoes for all using (lidera_ministerio(minha_pessoa_id(), ministerio_id))
  with check (lidera_ministerio(minha_pessoa_id(), ministerio_id));
create policy membros_leitura on ministerio_membros for select using (participa_ministerio(ministerio_id));
create policy membros_lider on ministerio_membros for all using (lidera_ministerio(minha_pessoa_id(), ministerio_id))
  with check (lidera_ministerio(minha_pessoa_id(), ministerio_id));
create policy mfuncoes_leitura on membro_funcoes for select using (participa_ministerio(ministerio_id));
create policy mfuncoes_lider on membro_funcoes for all using (lidera_ministerio(minha_pessoa_id(), ministerio_id))
  with check (lidera_ministerio(minha_pessoa_id(), ministerio_id));
create policy modelos_leitura on agenda_modelos for select using (participa_ministerio(ministerio_id));
create policy modelos_lider on agenda_modelos for all using (lidera_ministerio(minha_pessoa_id(), ministerio_id))
  with check (lidera_ministerio(minha_pessoa_id(), ministerio_id));
create policy compromissos_leitura on compromissos for select using (participa_ministerio(ministerio_id));
create policy compromissos_lider on compromissos for all using (lidera_ministerio(minha_pessoa_id(), ministerio_id))
  with check (lidera_ministerio(minha_pessoa_id(), ministerio_id));
create policy escalas_leitura on escalas for select using (
  exists (select 1 from compromissos c where c.id = compromisso_id and participa_ministerio(c.ministerio_id)
          and (c.escala_status = 'publicada' or lidera_ministerio(minha_pessoa_id(), c.ministerio_id))));
create policy escalas_lider on escalas for all using (
  exists (select 1 from compromissos c where c.id = compromisso_id and lidera_ministerio(minha_pessoa_id(), c.ministerio_id)));
create policy trocas_envolvidos on trocas for select using (
  solicitante_id = minha_pessoa_id() or substituto_id = minha_pessoa_id()
  or exists (select 1 from escalas e join compromissos c on c.id = e.compromisso_id
             where e.id = escala_id and lidera_ministerio(minha_pessoa_id(), c.ministerio_id)));
create policy indisp_propria on indisponibilidades for all
  using (pessoa_id = minha_pessoa_id()) with check (pessoa_id = minha_pessoa_id());
create policy indisp_lider on indisponibilidades for select using (
  exists (select 1 from ministerio_membros mm where mm.pessoa_id = indisponibilidades.pessoa_id
          and lidera_ministerio(minha_pessoa_id(), mm.ministerio_id)));
create policy presencas_leitura on presencas_compromisso for select using (
  pessoa_id = minha_pessoa_id() or exists (select 1 from compromissos c where c.id = compromisso_id
    and lidera_ministerio(minha_pessoa_id(), c.ministerio_id)));
create policy musicas_leitura on musicas for select using (participa_ministerio(ministerio_id));
create policy musicas_lider on musicas for all using (lidera_ministerio(minha_pessoa_id(), ministerio_id))
  with check (lidera_ministerio(minha_pessoa_id(), ministerio_id));
create policy tons_leitura on musica_tons for select using (
  exists (select 1 from musicas m where m.id = musica_id and participa_ministerio(m.ministerio_id)));
create policy tons_proprio on musica_tons for all using (pessoa_id = minha_pessoa_id())
  with check (pessoa_id = minha_pessoa_id());
create policy repertorio_leitura on repertorio_itens for select using (
  exists (select 1 from compromissos c where c.id = compromisso_id and participa_ministerio(c.ministerio_id)));

revoke execute on function gerar_compromissos(integer) from public, anon, authenticated;
revoke execute on function sugerir_escala(uuid) from public, anon, authenticated;
revoke execute on function aplicar_troca(uuid, uuid) from public, anon, authenticated;

-- Cria o Louvor com funções e agenda padrão (ajustáveis depois no app)
create or replace function criar_ministerio_louvor(p_igreja uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into ministerios (igreja_id, nome, slug, usa_repertorio, cor)
  values (p_igreja, 'Louvor', 'louvor', true, '#7c3aed')
  on conflict (igreja_id, slug) do update set nome = excluded.nome
  returning id into v_id;

  insert into ministerio_funcoes (ministerio_id, nome, ordem, vagas_padrao) values
    (v_id, 'Ministro', 1, 1), (v_id, 'Back vocal', 2, 2), (v_id, 'Violão', 3, 1),
    (v_id, 'Guitarra', 4, 1), (v_id, 'Baixo', 5, 1), (v_id, 'Teclado', 6, 1),
    (v_id, 'Bateria', 7, 1), (v_id, 'Som', 8, 1), (v_id, 'Projeção', 9, 1)
  on conflict (ministerio_id, nome) do nothing;

  if not exists (select 1 from agenda_modelos where ministerio_id = v_id) then
    insert into agenda_modelos (ministerio_id, tipo, titulo, dia_semana, horario, duracao_min) values
      (v_id, 'culto',  'Culto de domingo', 0, '19:00', 120),
      (v_id, 'culto',  'Culto de quarta',  3, '19:30', 120),
      (v_id, 'ensaio', 'Ensaio',           6, '16:00', 150);
  end if;
  return v_id;
end $$;
revoke execute on function criar_ministerio_louvor(uuid) from public, anon, authenticated;
