-- =====================================================================
-- Células, 2ª parte: discipulado (GUI), saúde do líder em treinamento,
-- aulas da escola e lembretes de escola/discipulado.
-- Conteúdo (módulos, livros, critérios, metas) é configurável por igreja;
-- os valores do seed são FICTÍCIOS até a igreja mandar o material oficial.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Trilha: código estável e livro do módulo
-- ---------------------------------------------------------------------
alter table trilha_etapas add column codigo text;
alter table trilha_etapas add column livro text;
create unique index trilha_etapas_codigo_uk on trilha_etapas (igreja_id, codigo) where codigo is not null;

-- ---------------------------------------------------------------------
-- Discipulado: discipulador acompanha o discípulo pelos módulos do GUI.
-- Não tem agenda fixa: encontros são marcados por disponibilidade.
-- ---------------------------------------------------------------------
create table discipulados (
  id               uuid primary key default gen_random_uuid(),
  igreja_id        uuid not null references igrejas(id),
  discipulador_id  uuid not null references pessoas(id),
  discipulo_id     uuid not null references pessoas(id) on delete cascade,
  etapa_atual_id   uuid references trilha_etapas(id),
  desde            date not null default current_date,
  ate              date,
  created_at       timestamptz not null default now(),
  check (discipulador_id <> discipulo_id),
  check (ate is null or ate >= desde)
);
create unique index discipulados_ativo_uk on discipulados (discipulo_id) where ate is null;
create index discipulados_discipulador_idx on discipulados (discipulador_id) where ate is null;

create table discipulado_encontros (
  id              uuid primary key default gen_random_uuid(),
  discipulado_id  uuid not null references discipulados(id) on delete cascade,
  inicio          timestamptz not null,
  realizado       boolean not null default false,   -- false = agendado
  etapa_id        uuid references trilha_etapas(id),
  notas           text,
  created_at      timestamptz not null default now()
);
create index discipulado_encontros_idx on discipulado_encontros (discipulado_id, inicio desc);

-- Concluir um módulo: grava na trilha da pessoa e avança a etapa atual
create or replace function concluir_modulo(p_discipulado uuid, p_etapa uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d discipulados%rowtype; prox uuid;
begin
  select * into d from discipulados where id = p_discipulado;
  if not found then raise exception 'discipulado inexistente'; end if;
  if d.discipulador_id <> coalesce(minha_pessoa_id(), d.discipulador_id) and auth.role() <> 'service_role' then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  insert into pessoa_trilha (pessoa_id, etapa_id, concluida_em, responsavel_id)
    values (d.discipulo_id, p_etapa, current_date, d.discipulador_id)
    on conflict (pessoa_id, etapa_id) do update set concluida_em = current_date, responsavel_id = excluded.responsavel_id;
  -- próximo módulo irmão (mesmo pai), por ordem
  select n.id into prox from trilha_etapas e
    join trilha_etapas n on n.igreja_id = e.igreja_id and n.pai_id is not distinct from e.pai_id
                        and n.ordem > e.ordem and n.ativa
   where e.id = p_etapa order by n.ordem limit 1;
  update discipulados set etapa_atual_id = prox where id = p_discipulado;
end $$;

-- ---------------------------------------------------------------------
-- Saúde do líder em treinamento: não é regra de multiplicação, é um
-- conjunto de pontos observados. 'auto' é calculado pelo sistema;
-- 'manual' é nota (0 a 10) dada pelo supervisor/pastor.
-- Códigos automáticos conhecidos:
--   frequencia_celula  % de presença nos encontros (8 semanas)
--   pessoas_geradas    discípulos ativos + visitantes consolidados (6 meses)
--   trilha             etapas da trilha concluídas
--   escola             frequência % na turma ativa/mais recente da escola
--   relatorios_em_dia  % de encontros da célula com relatório (8 semanas)
-- ---------------------------------------------------------------------
create table saude_criterios (
  id          uuid primary key default gen_random_uuid(),
  igreja_id   uuid not null references igrejas(id),
  codigo      text not null,
  nome        text not null,
  descricao   text,
  tipo        text not null check (tipo in ('auto', 'manual')),
  meta        numeric not null check (meta > 0),   -- valor que conta como 100%
  peso        smallint not null default 1 check (peso between 0 and 10),
  ordem       smallint not null default 0,
  ativo       boolean not null default true,
  unique (igreja_id, codigo)
);

create table saude_avaliacoes (
  id            uuid primary key default gen_random_uuid(),
  pessoa_id     uuid not null references pessoas(id) on delete cascade,
  criterio_id   uuid not null references saude_criterios(id) on delete cascade,
  nota          numeric not null check (nota between 0 and 10),
  observacao    text,
  avaliado_por  uuid references pessoas(id),
  avaliado_em   timestamptz not null default now()
);
create index saude_avaliacoes_idx on saude_avaliacoes (pessoa_id, criterio_id, avaliado_em desc);

-- Valor bruto de cada critério para a pessoa
create or replace function saude_valor(p_pessoa uuid, p_codigo text, p_criterio uuid) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare v numeric; cel uuid;
begin
  select celula_id into cel from celula_participantes where pessoa_id = p_pessoa and ate is null;
  case p_codigo
    when 'frequencia_celula' then
      select round(100.0 * count(*) filter (where pe.presente) / nullif(count(*), 0), 1) into v
      from encontros e left join presencas_encontro pe on pe.encontro_id = e.id and pe.pessoa_id = p_pessoa
      where e.celula_id = cel and e.status = 'realizado' and e.inicio > now() - interval '56 days';
    when 'pessoas_geradas' then
      select (select count(*) from discipulados where discipulador_id = p_pessoa and ate is null)
           + (select count(*) from acompanhamentos where responsavel_id = p_pessoa and status = 'concluido'
                and created_at > now() - interval '180 days') into v;
    when 'trilha' then
      select count(*) into v from pessoa_trilha where pessoa_id = p_pessoa and concluida_em is not null;
    when 'escola' then
      select b.frequencia_pct into v from escola_boletim b
       join escola_turmas t on t.id = b.turma_id
       where b.pessoa_id = p_pessoa order by t.inicio desc limit 1;
    when 'relatorios_em_dia' then
      select round(100.0 * count(*) filter (where e.relatorio_em is not null) / nullif(count(*), 0), 1) into v
      from encontros e where e.celula_id = cel and e.status <> 'cancelado'
        and e.inicio between now() - interval '56 days' and now() - interval '1 day';
    else
      -- manual: última nota
      select a.nota into v from saude_avaliacoes a
       where a.pessoa_id = p_pessoa and a.criterio_id = p_criterio order by a.avaliado_em desc limit 1;
  end case;
  return v;
end $$;

-- Detalhe por critério (null = sem dado ainda, não pesa no índice)
create or replace function saude_detalhe(p_pessoa uuid)
returns table (criterio_id uuid, codigo text, nome text, tipo text, valor numeric, meta numeric, pct numeric, peso smallint)
language sql stable security definer set search_path = public as $$
  select c.id, c.codigo, c.nome, c.tipo, x.v, c.meta,
         case when x.v is null then null else least(100, round(100 * x.v / c.meta, 0)) end, c.peso
  from celula_participantes cp
  join celulas ce on ce.id = cp.celula_id
  join saude_criterios c on c.igreja_id = ce.igreja_id and c.ativo
  cross join lateral (select saude_valor(cp.pessoa_id, c.codigo, c.id) as v) x
  where cp.pessoa_id = p_pessoa and cp.ate is null
  order by c.ordem, c.nome
$$;

-- Índice de saúde (0-100) dos líderes em treinamento ativos
create or replace view saude_lideres_treinamento with (security_invoker = true) as
select cp.pessoa_id, p.nome, cp.celula_id, c.nome as celula, c.estrutura_id, c.igreja_id,
       (select round(sum(d.pct * d.peso) / nullif(sum(d.peso) filter (where d.pct is not null), 0), 0)
          from saude_detalhe(cp.pessoa_id) d where d.pct is not null) as indice,
       (select count(*) from saude_detalhe(cp.pessoa_id) d where d.pct is null) as criterios_sem_dado
from celula_participantes cp
join pessoas p on p.id = cp.pessoa_id
join celulas c on c.id = cp.celula_id and c.status = 'ativa'
where cp.ate is null and cp.funcao = 'lider_treinamento';

-- ---------------------------------------------------------------------
-- Escola: frequência sobre as aulas já dadas (frequencia_pct) e sobre o
-- total do nível (frequencia_total_pct, usada para aprovar no fim).
-- ---------------------------------------------------------------------
create or replace view escola_boletim with (security_invoker = true) as
select m.id as matricula_id, m.turma_id, m.pessoa_id, m.status, n.total_aulas, n.frequencia_min,
       count(p.*) filter (where p.presente) as presencas,
       count(p.*) filter (where not p.presente) as faltas,
       round(100.0 * count(p.*) filter (where p.presente) / nullif(count(p.*), 0), 1) as frequencia_pct,
       round(100.0 * count(p.*) filter (where p.presente) / n.total_aulas, 1) as frequencia_total_pct
from escola_matriculas m
join escola_turmas t on t.id = m.turma_id
join escola_niveis n on n.id = t.nivel_id
left join escola_presencas p on p.matricula_id = m.id
group by m.id, n.total_aulas, n.frequencia_min;

create or replace function encerrar_turma(p_turma uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not ensina_turma(p_turma) and auth.role() <> 'service_role' then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  update escola_matriculas m set status =
    case when b.frequencia_total_pct >= b.frequencia_min then 'aprovada'::status_matricula else 'reprovada' end
  from escola_boletim b
  where b.matricula_id = m.id and m.turma_id = p_turma and m.status = 'ativa';
  update escola_turmas set encerrada = true where id = p_turma;
  -- aprovado conclui a etapa da trilha com o mesmo livro do nível
  insert into pessoa_trilha (pessoa_id, etapa_id, concluida_em)
  select m.pessoa_id, te.id, current_date
  from escola_matriculas m
  join escola_turmas t on t.id = m.turma_id
  join escola_niveis n on n.id = t.nivel_id
  join trilha_etapas te on te.igreja_id = t.igreja_id and te.livro = n.livro
  where m.turma_id = p_turma and m.status = 'aprovada'
  on conflict (pessoa_id, etapa_id) do update set concluida_em = excluded.concluida_em;
end $$;

-- ---------------------------------------------------------------------
-- Escola: fuso da turma e geração das aulas pelo dia/horário
-- ---------------------------------------------------------------------
alter table escola_turmas add column fuso text not null default 'America/Sao_Paulo';

create or replace function gerar_aulas(p_turma uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare t escola_turmas%rowtype; total smallint; n integer;
begin
  select * into t from escola_turmas where id = p_turma;
  if t.dia_semana is null or t.horario is null then raise exception 'turma sem dia/horário'; end if;
  select total_aulas into total from escola_niveis where id = t.nivel_id;
  insert into escola_aulas (turma_id, numero, inicio)
  select p_turma, row_number() over (order by d), (d::date + t.horario) at time zone t.fuso
  from generate_series(t.inicio, t.inicio + 400, interval '1 day') d
  where extract(dow from d) = t.dia_semana
  order by d limit total
  on conflict (turma_id, numero) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Regras novas
-- ---------------------------------------------------------------------
insert into regras_lembrete (igreja_id, codigo, offset_min, titulo, corpo) values
  (null, 'discipulado_agendado', -1440, 'Discipulado amanhã',        'Encontro com {pessoa} amanhã às {hora}.'),
  (null, 'discipulado_parado',   30240, 'Discipulado parado',        'Faz 3 semanas que você não se encontra com {pessoa}. Bora marcar?'),
  (null, 'escola_aula',          -1440, 'Aula amanhã: {turma}',      'Aula {numero} amanhã às {hora}. Leva o livro!'),
  (null, 'escola_faltas',            0, 'Faltas na escola',          '{pessoa} já tem {faltas} faltas em {turma}.')
on conflict do nothing;

create or replace function gerar_lembretes_discipulado() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer := 0; r record; rg regras_lembrete; v_vars jsonb; v_quando timestamptz;
begin
  -- encontro agendado: avisa discipulador e discípulo na véspera
  for r in
    select de.id, de.inicio, d.igreja_id, d.discipulador_id, d.discipulo_id,
           pd.nome as discipulador, po.nome as discipulo
    from discipulado_encontros de
    join discipulados d on d.id = de.discipulado_id and d.ate is null
    join pessoas pd on pd.id = d.discipulador_id
    join pessoas po on po.id = d.discipulo_id
    where not de.realizado and de.inicio between now() and now() + interval '2 days'
  loop
    rg := regra_efetiva(r.igreja_id, 'discipulado_agendado');
    continue when not coalesce(rg.ativa, false);
    v_quando := r.inicio + make_interval(mins => rg.offset_min);
    continue when v_quando > now() or v_quando < now() - interval '6 hours';
    v_vars := jsonb_build_object('hora', to_char(r.inicio at time zone 'America/Sao_Paulo', 'HH24:MI'), 'pessoa', r.discipulo);
    perform notificar(r.discipulador_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      '/celulas/discipulado', rg.codigo || ':' || r.id || ':' || r.discipulador_id, v_quando);
    v_vars := v_vars || jsonb_build_object('pessoa', r.discipulador);
    perform notificar(r.discipulo_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      null, rg.codigo || ':' || r.id || ':' || r.discipulo_id, v_quando);
    n := n + 2;
  end loop;

  -- sem encontro realizado há N minutos (padrão 21 dias) e nada agendado
  for r in
    select d.id, d.igreja_id, d.discipulador_id, p.nome,
           coalesce((select max(inicio) from discipulado_encontros x where x.discipulado_id = d.id and x.realizado),
                    d.desde::timestamptz) as ultimo
    from discipulados d join pessoas p on p.id = d.discipulo_id
    where d.ate is null
      and not exists (select 1 from discipulado_encontros x where x.discipulado_id = d.id
                      and not x.realizado and x.inicio > now())
  loop
    rg := regra_efetiva(r.igreja_id, 'discipulado_parado');
    continue when not coalesce(rg.ativa, false);
    continue when r.ultimo + make_interval(mins => rg.offset_min) > now();
    v_vars := jsonb_build_object('pessoa', r.nome);
    -- uma cobrança por último encontro
    perform notificar(r.discipulador_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      '/celulas/discipulado', rg.codigo || ':' || r.id || ':' || r.ultimo::date);
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function gerar_lembretes_escola() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer := 0; r record; rg regras_lembrete; v_vars jsonb; v_quando timestamptz;
begin
  -- véspera da aula: alunos ativos + professores
  for r in
    select a.id, a.numero, a.inicio, t.nome as turma, t.igreja_id, t.fuso, alvo.pessoa_id
    from escola_aulas a
    join escola_turmas t on t.id = a.turma_id and not t.encerrada
    cross join lateral (
      select m.pessoa_id from escola_matriculas m where m.turma_id = t.id and m.status = 'ativa'
      union select t.professor_id where t.professor_id is not null
      union select tp.pessoa_id from escola_turma_professores tp where tp.turma_id = t.id
    ) alvo
    where a.inicio between now() and now() + interval '2 days'
  loop
    rg := regra_efetiva(r.igreja_id, 'escola_aula');
    continue when not coalesce(rg.ativa, false);
    v_quando := r.inicio + make_interval(mins => rg.offset_min);
    continue when v_quando > now() or v_quando < now() - interval '6 hours';
    v_vars := jsonb_build_object('turma', r.turma, 'numero', r.numero,
                                 'hora', to_char(r.inicio at time zone r.fuso, 'HH24:MI'));
    perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      null, rg.codigo || ':' || r.id || ':' || r.pessoa_id, v_quando);
    n := n + 1;
  end loop;

  -- 2+ faltas: aluno e coordenador (ou professor), uma vez por quantidade de faltas
  for r in
    select b.matricula_id, b.faltas, b.pessoa_id, p.nome, t.nome as turma, t.igreja_id,
           coalesce(t.coordenador_id, t.professor_id) as coord
    from escola_boletim b
    join escola_turmas t on t.id = b.turma_id and not t.encerrada
    join pessoas p on p.id = b.pessoa_id
    where b.status = 'ativa' and b.faltas >= 2
  loop
    rg := regra_efetiva(r.igreja_id, 'escola_faltas');
    continue when not coalesce(rg.ativa, false);
    v_vars := jsonb_build_object('pessoa', r.nome, 'faltas', r.faltas, 'turma', r.turma);
    perform notificar(r.pessoa_id, rg.codigo, 'Faltas na escola',
                      'Você já tem ' || r.faltas || ' faltas em ' || r.turma || '. Fala com seu professor.', null,
                      rg.codigo || ':' || r.matricula_id || ':' || r.faltas || ':aluno');
    if r.coord is not null then
      perform notificar(r.coord, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars), null,
                        rg.codigo || ':' || r.matricula_id || ':' || r.faltas || ':coord');
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke execute on function gerar_lembretes_discipulado() from public, anon, authenticated;
revoke execute on function gerar_lembretes_escola() from public, anon, authenticated;
revoke execute on function gerar_aulas(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table discipulados enable row level security;
alter table discipulado_encontros enable row level security;
alter table saude_criterios enable row level security;
alter table saude_avaliacoes enable row level security;

create policy discipulados_leitura on discipulados for select using (
  discipulador_id = minha_pessoa_id() or discipulo_id = minha_pessoa_id() or acompanha_pessoa(discipulo_id)
  or tem_papel(igreja_id, '{secretaria}')
);
create policy discipulados_escrita on discipulados for all using (
  discipulador_id = minha_pessoa_id() or acompanha_pessoa(discipulo_id) or tem_papel(igreja_id, '{secretaria}')
) with check (
  discipulador_id = minha_pessoa_id() or acompanha_pessoa(discipulo_id) or tem_papel(igreja_id, '{secretaria}')
);
create policy disc_encontros_rw on discipulado_encontros for all using (
  exists (select 1 from discipulados d where d.id = discipulado_id
          and (d.discipulador_id = minha_pessoa_id() or d.discipulo_id = minha_pessoa_id()))
) with check (
  exists (select 1 from discipulados d where d.id = discipulado_id and d.discipulador_id = minha_pessoa_id())
);
create policy saude_criterios_leitura on saude_criterios for select using (ativo);
create policy saude_criterios_admin on saude_criterios for all using (tem_papel(igreja_id, '{secretaria}'))
  with check (tem_papel(igreja_id, '{secretaria}'));
-- nota manual: só quem supervisiona a célula da pessoa (não ela mesma)
create policy saude_avaliacoes_leitura on saude_avaliacoes for select using (
  acompanha_pessoa(pessoa_id) and pessoa_id <> minha_pessoa_id()
);
create policy saude_avaliacoes_escrita on saude_avaliacoes for insert with check (
  pessoa_id <> minha_pessoa_id() and exists (
    select 1 from celula_participantes cp where cp.pessoa_id = saude_avaliacoes.pessoa_id and cp.ate is null
      and supervisiona_celula(cp.celula_id))
);
