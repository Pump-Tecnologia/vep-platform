-- =====================================================================
-- Células: do registro da reunião pro cuidado com as pessoas.
-- Relatório completo, faltosos, situação do visitante, celebrações,
-- visita do supervisor, termômetro da célula e comparativos.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Números que cada igreja pode ajustar. Sem linha, valem os padrões.
-- ---------------------------------------------------------------------
create table celulas_parametros (
  igreja_id          uuid primary key references igrejas(id) on delete cascade,
  faltas_lider       smallint not null default 2 check (faltas_lider between 1 and 20),
  faltas_supervisor  smallint not null default 3 check (faltas_supervisor between 1 and 20),
  presenca_meta      smallint not null default 70 check (presenca_meta between 1 and 100),
  relatorios_meta    smallint not null default 75 check (relatorios_meta between 1 and 100),
  visitante_dias     smallint not null default 30 check (visitante_dias between 7 and 180),
  sinais_verde       smallint not null default 3 check (sinais_verde between 1 and 4),
  sinais_amarelo     smallint not null default 2 check (sinais_amarelo between 0 and 4),
  check (sinais_amarelo < sinais_verde)
);

create or replace function parametros_celulas(p_igreja uuid) returns celulas_parametros
language plpgsql stable security definer set search_path = public as $$
declare p celulas_parametros;
begin
  select * into p from celulas_parametros where igreja_id = p_igreja;
  if not found then
    p := (p_igreja, 2, 3, 70, 75, 30, 3, 2);
  end if;
  return p;
end $$;

-- ---------------------------------------------------------------------
-- Relatório da reunião
-- ---------------------------------------------------------------------
-- externo: a célula foi junto a um culto ou evento. A reunião conta como feita,
-- mas quem não foi não leva falta e o número não entra na média da célula.
alter table encontros add column externo boolean not null default false;
alter table presencas_encontro add column decidiu boolean not null default false;

-- Separada do encontro porque quem participa da célula lê o encontro, e a oração não é pra todos
create table encontro_oracoes (
  encontro_id  uuid primary key references encontros(id) on delete cascade,
  texto        text not null,
  autor_id     uuid references pessoas(id) on delete set null,
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Visitante: Aguardando contato > Contactado > Retornou > Integrado.
-- status continua sendo a fila de trabalho; situacao é onde a pessoa está.
-- ---------------------------------------------------------------------
alter table acompanhamentos add column retornou_em timestamptz;
alter table acompanhamentos add column situacao text generated always as (
  case when status = 'concluido' then 'integrado'
       when status = 'perdido' then 'perdido'
       when retornou_em is not null then 'retornou'
       when ultimo_contato is not null or status = 'em_andamento' then 'contactado'
       else 'aguardando' end) stored;

-- Voltou = presente num encontro da mesma célula depois daquele em que apareceu.
-- Recalcula do zero, então corrigir o relatório corrige a situação.
create or replace function marcar_retornos(p_celula uuid default null) returns void
language sql security definer set search_path = public as $$
  update acompanhamentos a set retornou_em = x.voltou
  from (
    select ac.id, (select min(e.inicio) from presencas_encontro pe join encontros e on e.id = pe.encontro_id
                   where pe.pessoa_id = ac.pessoa_id and pe.presente and e.celula_id = ac.celula_id
                     and e.inicio > coalesce(o.inicio, ac.created_at)) as voltou
    from acompanhamentos ac left join encontros o on o.id = ac.encontro_id
    where ac.status in ('aberto', 'em_andamento') and ac.motivo in ('visitante', 'interesse')
      and (p_celula is null or ac.celula_id = p_celula)
  ) x
  where x.id = a.id and a.retornou_em is distinct from x.voltou
$$;

-- Integrado = deixou de ser frequentador, em qualquer célula
create or replace function participante_integrado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.ate is null and new.funcao <> 'frequentador' then
    update acompanhamentos set status = 'concluido'
    where pessoa_id = new.pessoa_id and motivo in ('visitante', 'interesse') and status in ('aberto', 'em_andamento');
  end if;
  return null;
end $$;
create trigger participante_integrado after insert or update of funcao, ate on celula_participantes
  for each row execute function participante_integrado();

select marcar_retornos();
update acompanhamentos a set status = 'concluido'
where a.motivo in ('visitante', 'interesse') and a.status in ('aberto', 'em_andamento')
  and exists (select 1 from celula_participantes cp where cp.pessoa_id = a.pessoa_id and cp.ate is null and cp.funcao <> 'frequentador');

-- Mesma função, com mais três informações: evento externo, quem decidiu e a oração.
-- p_visitantes aceita "decidiu": true. Reenviar corrige o relatório sem perder os visitantes.
drop function enviar_relatorio(uuid, uuid[], jsonb, smallint, integer, text, text, uuid);
create function enviar_relatorio(
  p_encontro uuid,
  p_presentes uuid[],
  p_visitantes jsonb default '[]',
  p_decisoes smallint default 0,
  p_oferta_centavos integer default null,
  p_observacoes text default null,
  p_foto_url text default null,
  p_autor uuid default null,      -- usado quando chamado pelo servidor (service role)
  p_externo boolean default false,
  p_local text default null,
  p_decididos uuid[] default '{}',
  p_oracao text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_celula celulas%rowtype;
  v_enc encontros%rowtype;
  v_visit jsonb;
  v_pessoa uuid;
  v_lider uuid;
  v_tel text;
  v_antes uuid[];
  v_presentes uuid[] := coalesce(p_presentes, '{}') || coalesce(p_decididos, '{}');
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

  select coalesce(array_agg(pessoa_id), '{}') into v_antes from presencas_encontro where encontro_id = p_encontro and visitante;
  delete from presencas_encontro where encontro_id = p_encontro;
  insert into presencas_encontro (encontro_id, pessoa_id, presente, visitante, decidiu)
  select p_encontro, x.id, x.id = any (v_presentes), x.id = any (v_presentes) and x.id = any (v_antes),
         x.id = any (coalesce(p_decididos, '{}'))
  from (
    select cp.pessoa_id as id from celula_participantes cp where cp.celula_id = v_celula.id and cp.ate is null
    union
    -- visitante de outra célula, já registrado neste encontro
    select a from unnest(v_antes) a where a = any (v_presentes)
  ) x;

  for v_visit in select * from jsonb_array_elements(coalesce(p_visitantes, '[]')) loop
    v_tel := nullif(regexp_replace(coalesce(v_visit->>'telefone', ''), '\D', '', 'g'), '');
    v_pessoa := null;
    if v_tel is not null then
      select id into v_pessoa from pessoas where telefone = v_tel limit 1;
    end if;
    if v_pessoa is null then
      insert into pessoas (nome, telefone) values (trim(v_visit->>'nome'), v_tel) returning id into v_pessoa;
    end if;
    insert into presencas_encontro (encontro_id, pessoa_id, presente, visitante, decidiu)
      values (p_encontro, v_pessoa, true, true, coalesce((v_visit->>'decidiu')::boolean, false))
      on conflict (encontro_id, pessoa_id) do update
        set presente = true, visitante = true, decidiu = presencas_encontro.decidiu or excluded.decidiu;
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
  end loop;

  -- Quem decidiu e ainda não tem ninguém cuidando entra na fila do líder
  insert into acompanhamentos (igreja_id, pessoa_id, celula_id, encontro_id, responsavel_id, motivo)
  select v_celula.igreja_id, pe.pessoa_id, v_celula.id, p_encontro, v_lider, 'decisao'
  from presencas_encontro pe
  where pe.encontro_id = p_encontro and pe.decidiu
    and pe.pessoa_id is distinct from v_lider
    and not exists (select 1 from acompanhamentos a where a.pessoa_id = pe.pessoa_id
                    and (a.status in ('aberto', 'em_andamento') or (a.encontro_id = p_encontro and a.motivo = 'decisao')));

  update encontros set
    status = 'realizado',
    relatorio_em = coalesce(relatorio_em, now()),   -- corrigir depois não vira atraso
    relatorio_por = coalesce(minha_pessoa_id(), p_autor),
    externo = coalesce(p_externo, false),
    local = coalesce(nullif(trim(p_local), ''), local),
    total_presentes = (select count(*) from presencas_encontro where encontro_id = p_encontro and presente),
    total_visitantes = (select count(*) from presencas_encontro where encontro_id = p_encontro and visitante),
    decisoes = greatest(coalesce(p_decisoes, 0), (select count(*) from presencas_encontro where encontro_id = p_encontro and decidiu)),
    oferta_centavos = p_oferta_centavos,
    observacoes = p_observacoes,
    foto_url = coalesce(p_foto_url, foto_url)
  where id = p_encontro;

  if nullif(trim(p_oracao), '') is null then
    delete from encontro_oracoes where encontro_id = p_encontro;
  else
    insert into encontro_oracoes (encontro_id, texto, autor_id) values (p_encontro, trim(p_oracao), coalesce(minha_pessoa_id(), p_autor))
    on conflict (encontro_id) do update set texto = excluded.texto, autor_id = excluded.autor_id, updated_at = now();
  end if;

  perform marcar_retornos(v_celula.id);
end $$;

-- ---------------------------------------------------------------------
-- Cuidado com as pessoas
-- ---------------------------------------------------------------------
-- Faltas seguidas de cada participante: encontros com relatório depois da última
-- vez que veio (ou desde que entrou). Líder fica de fora.
create view celula_faltosos with (security_invoker = true) as
select cp.celula_id, c.igreja_id, c.estrutura_id, c.nome as celula, cp.pessoa_id, p.nome, p.telefone, cp.funcao,
       u.veio as ultima_presenca, coalesce(u.veio, cp.desde::timestamptz) as sem_vir_desde,
       f.faltas, f.ultimo_encontro
from celula_participantes cp
join celulas c on c.id = cp.celula_id and c.status = 'ativa'
join pessoas p on p.id = cp.pessoa_id
cross join lateral (
  select max(e.inicio) as veio from presencas_encontro pe join encontros e on e.id = pe.encontro_id
  where pe.pessoa_id = cp.pessoa_id and pe.presente and e.celula_id = cp.celula_id
) u
cross join lateral (
  select count(*)::int as faltas, max(e.inicio) as ultimo_encontro
  from encontros e
  where e.celula_id = cp.celula_id and e.status = 'realizado' and not e.externo
    and e.inicio > coalesce(u.veio, '-infinity') and (e.inicio at time zone c.fuso)::date >= cp.desde
) f
where cp.ate is null and cp.funcao <> 'lider' and f.faltas > 0;

-- O que celebrar nos próximos dias: aniversário, anos de célula e etapa da trilha
-- concluída na semana que passou.
create or replace function celebracoes_celula(p_celula uuid, p_de date default (now() at time zone 'America/Sao_Paulo')::date, p_dias integer default 7)
returns table (pessoa_id uuid, nome text, telefone text, tipo text, data date, detalhe text)
language sql stable security definer set search_path = public as $$
  with gente as (
    select cp.pessoa_id, p.nome, p.telefone, p.data_nascimento, cp.desde
    from celula_participantes cp join pessoas p on p.id = cp.pessoa_id
    where cp.celula_id = p_celula and cp.ate is null
  ), datas as (
    select g.*, proximo_aniversario(g.data_nascimento, p_de) as niver, proximo_aniversario(g.desde, p_de) as volta from gente g
  )
  select d.pessoa_id, d.nome, d.telefone, 'aniversario', d.niver, 'faz aniversário' from datas d
  where d.niver < p_de + p_dias
  union all
  select d.pessoa_id, d.nome, d.telefone, 'tempo_celula', d.volta,
         'completa ' || x.anos || case when x.anos = 1 then ' ano' else ' anos' end || ' de célula'
  from datas d cross join lateral (select extract(year from d.volta)::int - extract(year from d.desde)::int as anos) x
  where d.volta < p_de + p_dias and x.anos > 0
  union all
  select g.pessoa_id, g.nome, g.telefone, 'trilha', t.concluida_em, 'concluiu ' || te.nome
  from gente g join pessoa_trilha t on t.pessoa_id = g.pessoa_id join trilha_etapas te on te.id = t.etapa_id
  where t.concluida_em >= p_de - 7 and t.concluida_em < p_de
  order by 5, 2
$$;

-- ---------------------------------------------------------------------
-- Supervisão
-- ---------------------------------------------------------------------
create table supervisao_visitas (
  id                  uuid primary key default gen_random_uuid(),
  celula_id           uuid not null references celulas(id) on delete cascade,
  supervisor_id       uuid references pessoas(id) on delete set null,
  data                date not null,
  feedback            text not null,
  pontos_atencao      text,
  plano_acao          text,
  plano_prazo         date,
  plano_concluido_em  date,
  created_at          timestamptz not null default now(),
  check (plano_acao is not null or (plano_prazo is null and plano_concluido_em is null))
);
create index supervisao_visitas_celula_idx on supervisao_visitas (celula_id, data desc);

-- Quem cuida da célula: o responsável mais próximo subindo a rede, que não seja o próprio líder
create or replace function supervisor_da_celula(p_celula uuid) returns uuid
language sql stable security definer set search_path = public as $$
  with recursive acima as (
    select e.id, e.pai_id, e.responsavel_id, 1 as passo from estruturas e join celulas c on c.estrutura_id = e.id where c.id = p_celula
    union all
    select e.id, e.pai_id, e.responsavel_id, a.passo + 1 from estruturas e join acima a on e.id = a.pai_id where a.passo < 20
  )
  select responsavel_id from acima
  where responsavel_id is not null and not exists (
    select 1 from celula_participantes l where l.celula_id = p_celula and l.pessoa_id = responsavel_id and l.funcao = 'lider' and l.ate is null)
  order by passo limit 1
$$;

-- ---------------------------------------------------------------------
-- Indicadores (últimas 8 semanas)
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
  round(avg(e.total_presentes) filter (where e.status = 'realizado' and not e.externo), 1) as media_presentes,
  sum(e.total_visitantes) filter (where e.status = 'realizado') as visitantes_8s,
  sum(e.decisoes) filter (where e.status = 'realizado') as decisoes_8s,
  count(*) filter (where e.status = 'previsto' and e.inicio < now() - interval '12 hours') as relatorios_atrasados,
  max(e.inicio) filter (where e.status = 'realizado') as ultimo_encontro
from celulas c
left join encontros e on e.celula_id = c.id and e.inicio > now() - interval '56 days'
where c.status = 'ativa'
group by c.id;

create or replace function saude_valor(p_pessoa uuid, p_codigo text, p_criterio uuid) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare v numeric; cel uuid;
begin
  select celula_id into cel from celula_participantes where pessoa_id = p_pessoa and ate is null;
  case p_codigo
    when 'frequencia_celula' then
      select round(100.0 * count(*) filter (where pe.presente) / nullif(count(*), 0), 1) into v
      from encontros e left join presencas_encontro pe on pe.encontro_id = e.id and pe.pessoa_id = p_pessoa
      where e.celula_id = cel and e.status = 'realizado' and not e.externo and e.inicio > now() - interval '56 days';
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

-- Termômetro: quatro sinais. Célula que ainda não teve reunião fica sem cor.
create view celulas_termometro with (security_invoker = true) as
select x.celula_id, x.igreja_id, x.estrutura_id, x.nome, x.presenca_pct, x.relatorios_pct, x.visitantes, x.em_treinamento,
       x.presenca_ok, x.relatorios_ok, x.visitantes_ok, x.treinamento_ok, s.sinais,
       case when x.encontros = 0 then null when s.sinais >= x.sinais_verde then 'verde'
            when s.sinais >= x.sinais_amarelo then 'amarelo' else 'vermelho' end as cor
from (
  select c.id as celula_id, c.igreja_id, c.estrutura_id, c.nome, pr.sinais_verde, pr.sinais_amarelo,
         e.encontros, p.pct as presenca_pct, e.pct as relatorios_pct, v.n as visitantes, t.n as em_treinamento,
         coalesce(p.pct >= pr.presenca_meta, false) as presenca_ok,
         coalesce(e.pct >= pr.relatorios_meta, false) as relatorios_ok,
         v.n > 0 as visitantes_ok, t.n > 0 as treinamento_ok
  from celulas c
  cross join lateral parametros_celulas(c.igreja_id) pr
  -- encontro sem relatório só pesa depois de 48h
  cross join lateral (
    select count(*) as encontros, round(100.0 * count(en.relatorio_em) / nullif(count(*), 0)) as pct
    from encontros en
    where en.celula_id = c.id and en.status <> 'cancelado' and en.inicio > now() - interval '56 days'
      and (en.relatorio_em is not null or en.inicio < now() - interval '48 hours')
  ) e
  cross join lateral (
    select round(100.0 * count(*) filter (where pe.presente) / nullif(count(*), 0)) as pct
    from presencas_encontro pe join encontros en on en.id = pe.encontro_id
    where en.celula_id = c.id and en.status = 'realizado' and not en.externo and not pe.visitante
      and en.inicio > now() - interval '56 days'
  ) p
  cross join lateral (
    select coalesce(sum(en.total_visitantes), 0)::int as n from encontros en
    where en.celula_id = c.id and en.status = 'realizado' and en.inicio > now() - make_interval(days => pr.visitante_dias)
  ) v
  cross join lateral (
    select count(*)::int as n from celula_participantes cp
    where cp.celula_id = c.id and cp.ate is null and cp.funcao = 'lider_treinamento'
  ) t
  where c.status = 'ativa'
) x
cross join lateral (select x.presenca_ok::int + x.relatorios_ok::int + x.visitantes_ok::int + x.treinamento_ok::int as sinais) s;

-- Comparativo por 'rede', 'regiao' ou 'dia'. Recebe as células que a pessoa pode ver:
-- quem decide o alcance é o servidor. membros_antes = no começo do período.
create or replace function comparar_celulas(p_celulas uuid[], p_por text, p_semanas integer default 8)
returns table (chave text, grupo text, celulas integer, membros integer, membros_antes integer, media_presentes numeric,
               visitantes integer, decisoes integer, verdes integer, amarelas integer, vermelhas integer)
language sql stable security definer set search_path = public as $$
  with recursive raiz as (
    select e.id, e.id as topo, e.nome, e.pai_id from estruturas e where e.pai_id is null
    union all
    select f.id, r.topo, r.nome, f.pai_id from estruturas f join raiz r on f.pai_id = r.id
  ), base as (
    select c.id,
           case p_por when 'rede' then r.topo::text when 'dia' then c.dia_semana::text
                      else coalesce(lower(trim(c.bairro)), lower(trim(c.cidade))) end as chave,
           case p_por when 'rede' then r.nome
                      when 'dia' then (array['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'])[c.dia_semana + 1]
                      else coalesce(trim(c.bairro), trim(c.cidade)) end as grupo,
           (select count(*) from celula_participantes cp where cp.celula_id = c.id and cp.funcao <> 'frequentador' and cp.ate is null) as membros,
           (select count(*) from celula_participantes cp where cp.celula_id = c.id and cp.funcao <> 'frequentador'
              and cp.desde <= current_date - p_semanas * 7 and (cp.ate is null or cp.ate > current_date - p_semanas * 7)) as antes,
           en.media, en.visitantes, en.decisoes, t.cor
    from celulas c
    left join raiz r on r.id = c.estrutura_id
    left join celulas_termometro t on t.celula_id = c.id
    cross join lateral (
      select avg(e.total_presentes) filter (where not e.externo) as media, sum(e.total_visitantes) as visitantes, sum(e.decisoes) as decisoes
      from encontros e where e.celula_id = c.id and e.status = 'realizado' and e.inicio > now() - make_interval(weeks => p_semanas)
    ) en
    where c.id = any (p_celulas) and c.status = 'ativa' and p_por in ('rede', 'regiao', 'dia')
  )
  select b.chave, coalesce(min(b.grupo), case p_por when 'rede' then 'Sem rede' else 'Sem endereço' end),
         count(*)::int, sum(b.membros)::int, sum(b.antes)::int, round(avg(b.media), 1),
         coalesce(sum(b.visitantes), 0)::int, coalesce(sum(b.decisoes), 0)::int,
         count(*) filter (where b.cor = 'verde')::int, count(*) filter (where b.cor = 'amarelo')::int, count(*) filter (where b.cor = 'vermelho')::int
  from base b group by b.chave
  order by case when p_por = 'dia' then b.chave end, sum(b.membros) desc, 2
$$;

-- ---------------------------------------------------------------------
-- Avisos
-- ---------------------------------------------------------------------
update regras_lembrete set corpo = '{pessoa} não vem há {faltas} encontros. Que tal mandar uma mensagem?'
where igreja_id is null and codigo = 'faltas_seguidas';
insert into regras_lembrete (igreja_id, codigo, offset_min, titulo, corpo) values
  (null, 'faltas_supervisor',    0, 'Sumiu da célula: {pessoa}', '{faltas} faltas seguidas na {celula}. Veja com o líder como ajudar.'),
  (null, 'celebracoes_semana', 540, 'Pra celebrar nesta semana', '{lista}');

create or replace function gerar_lembretes_celulas() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer := 0;
  r record;
  rg regras_lembrete;
  v_vars jsonb;
  v_quando timestamptz;
begin
  perform gerar_encontros(21);

  -- Estudo publicado: avisa líderes e líderes em treinamento das células alcançadas
  for r in
    select es.id, es.titulo, es.igreja_id, cp.pessoa_id
    from estudos es
    join celulas c on c.igreja_id = es.igreja_id and c.status = 'ativa'
         and (es.estrutura_id is null or c.estrutura_id = es.estrutura_id)
    join celula_participantes cp on cp.celula_id = c.id and cp.ate is null
         and cp.funcao in ('lider', 'lider_treinamento')
    where es.publicado and es.publicado_em > now() - interval '2 days'
  loop
    rg := regra_efetiva(r.igreja_id, 'estudo_publicado');
    continue when not coalesce(rg.ativa, false);
    v_vars := jsonb_build_object('estudo', r.titulo);
    perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      '/celulas/estudos/' || r.id, rg.codigo || ':' || r.id || ':' || r.pessoa_id);
    n := n + 1;
  end loop;

  -- Lembretes antes do encontro, para líderes e líderes em treinamento
  for r in
    select e.id as encontro_id, e.inicio, c.id as celula_id, c.nome as celula, c.igreja_id, c.fuso,
           cp.pessoa_id, es.titulo as estudo
    from encontros e
    join celulas c on c.id = e.celula_id and c.status = 'ativa'
    join celula_participantes cp on cp.celula_id = c.id and cp.ate is null
         and cp.funcao in ('lider', 'lider_treinamento')
    left join estudos es on es.id = e.estudo_id
    where e.status = 'previsto' and e.inicio between now() and now() + interval '3 days'
  loop
    v_vars := jsonb_build_object(
      'celula', r.celula,
      'data', to_char(r.inicio at time zone r.fuso, 'DD/MM'),
      'hora', to_char(r.inicio at time zone r.fuso, 'HH24:MI'),
      'estudo', coalesce(r.estudo, 'ainda não publicado'));
    for rg in select (regra_efetiva(r.igreja_id, c)).* from unnest(array['celula_estudo','celula_convite','celula_checklist']) c loop
      continue when rg.id is null or not rg.ativa;
      v_quando := r.inicio + make_interval(mins => rg.offset_min);
      continue when v_quando > now() or v_quando < now() - interval '6 hours';
      perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                        '/celulas/' || r.celula_id, rg.codigo || ':' || r.encontro_id || ':' || r.pessoa_id, v_quando);
      n := n + 1;
    end loop;
  end loop;

  -- Relatório atrasado: cobra o líder e depois o responsável da estrutura
  for r in
    select e.id as encontro_id, e.inicio, c.id as celula_id, c.nome as celula, c.igreja_id, c.fuso,
           c.duracao_min, c.estrutura_id
    from encontros e join celulas c on c.id = e.celula_id and c.status = 'ativa'
    where e.status = 'previsto' and e.relatorio_em is null
      and e.inicio between now() - interval '7 days' and now()
  loop
    v_vars := jsonb_build_object('celula', r.celula, 'data', to_char(r.inicio at time zone r.fuso, 'DD/MM'));

    rg := regra_efetiva(r.igreja_id, 'relatorio_lider');
    if coalesce(rg.ativa, false) and r.inicio + make_interval(mins => r.duracao_min + rg.offset_min) <= now() then
      insert into notificacoes (pessoa_id, tipo, titulo, corpo, url, chave)
      select cp.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
             '/celulas/relatorio/' || r.encontro_id, rg.codigo || ':' || r.encontro_id || ':' || cp.pessoa_id
      from celula_participantes cp
      where cp.celula_id = r.celula_id and cp.ate is null and cp.funcao = 'lider'
      on conflict (chave) do nothing;
      n := n + 1;
    end if;

    rg := regra_efetiva(r.igreja_id, 'relatorio_supervisor');
    if coalesce(rg.ativa, false) and r.estrutura_id is not null
       and r.inicio + make_interval(mins => r.duracao_min + rg.offset_min) <= now()
       -- só quando repete: o encontro anterior também ficou sem relatório ou chegou depois do prazo
       and (select an.relatorio_em is null or an.relatorio_em > an.inicio + make_interval(mins => r.duracao_min + rg.offset_min)
            from encontros an where an.celula_id = r.celula_id and an.inicio < r.inicio and an.status <> 'cancelado'
            order by an.inicio desc limit 1) then
      insert into notificacoes (pessoa_id, tipo, titulo, corpo, url, chave)
      select s, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
             '/painel/celulas/' || r.celula_id, rg.codigo || ':' || r.encontro_id || ':' || s
      from supervisor_da_celula(r.celula_id) s where s is not null
      on conflict (chave) do nothing;
      n := n + 1;
    end if;
  end loop;

  -- Visitantes / acompanhamentos abertos
  for r in
    select a.id, a.responsavel_id, a.igreja_id, a.created_at, p.nome
    from acompanhamentos a join pessoas p on p.id = a.pessoa_id
    where a.status in ('aberto', 'em_andamento') and a.responsavel_id is not null
      and a.motivo in ('visitante', 'interesse') and a.created_at > now() - interval '7 days'
  loop
    rg := regra_efetiva(r.igreja_id, 'visitante_contato');
    continue when not coalesce(rg.ativa, false);
    v_vars := jsonb_build_object('pessoa', r.nome);
    perform notificar(r.responsavel_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      '/celulas/acompanhamentos', rg.codigo || ':' || r.id,
                      r.created_at + make_interval(mins => rg.offset_min));
    n := n + 1;
  end loop;

  -- Faltas seguidas: líder primeiro, supervisor se continuar. A chave leva a última
  -- presença, então é um aviso por sumiço, não um por semana.
  for r in
    select fa.*, c.igreja_id, pr.faltas_lider, pr.faltas_supervisor, supervisor_da_celula(c.id) as supervisor_id,
           (select l.pessoa_id from celula_participantes l where l.celula_id = c.id
              and l.funcao = 'lider' and l.ate is null limit 1) as lider_id
    from celula_faltosos fa
    join celulas c on c.id = fa.celula_id
    cross join lateral parametros_celulas(c.igreja_id) pr
    where fa.ultimo_encontro > now() - interval '21 days' and fa.faltas >= least(pr.faltas_lider, pr.faltas_supervisor)
  loop
    v_vars := jsonb_build_object('pessoa', r.nome, 'faltas', r.faltas, 'celula', r.celula);
    rg := regra_efetiva(r.igreja_id, 'faltas_seguidas');
    if coalesce(rg.ativa, false) and r.lider_id is not null and r.faltas >= r.faltas_lider then
      perform notificar(r.lider_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                        '/app/celula/' || r.celula_id, rg.codigo || ':' || r.pessoa_id || ':' || extract(epoch from r.sem_vir_desde));
      n := n + 1;
    end if;
    rg := regra_efetiva(r.igreja_id, 'faltas_supervisor');
    if coalesce(rg.ativa, false) and r.supervisor_id is not null and r.faltas >= r.faltas_supervisor then
      perform notificar(r.supervisor_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                        '/painel/celulas/' || r.celula_id, rg.codigo || ':' || r.pessoa_id || ':' || extract(epoch from r.sem_vir_desde));
      n := n + 1;
    end if;
  end loop;

  -- Aniversariantes: avisa o líder um dia antes
  for r in
    select cp.pessoa_id, p.nome, p.data_nascimento, c.igreja_id, c.fuso,
           (select l.pessoa_id from celula_participantes l where l.celula_id = cp.celula_id
              and l.funcao = 'lider' and l.ate is null limit 1) as lider_id,
           proximo_aniversario(p.data_nascimento, (now() at time zone c.fuso)::date) as niver
    from celula_participantes cp
    join celulas c on c.id = cp.celula_id and c.status = 'ativa'
    join pessoas p on p.id = cp.pessoa_id and p.data_nascimento is not null
    where cp.ate is null and cp.funcao <> 'lider'
  loop
    continue when r.lider_id is null;
    rg := regra_efetiva(r.igreja_id, 'aniversario_semana');
    continue when not coalesce(rg.ativa, false);
    v_quando := (r.niver::timestamp + time '09:00') at time zone r.fuso + make_interval(mins => rg.offset_min);
    continue when v_quando > now() or v_quando < now() - interval '6 hours';
    v_vars := jsonb_build_object('pessoa', r.nome, 'data', to_char(r.niver, 'DD/MM'));
    perform notificar(r.lider_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      null, rg.codigo || ':' || r.niver || ':' || r.pessoa_id, v_quando);
    n := n + 1;
  end loop;

  -- Segunda de manhã: o que a célula tem pra celebrar na semana
  for r in
    select c.id as celula_id, c.igreja_id, c.fuso, l.pessoa_id as lider_id,
           date_trunc('week', now() at time zone c.fuso)::date as semana
    from celulas c
    join celula_participantes l on l.celula_id = c.id and l.funcao = 'lider' and l.ate is null
    where c.status = 'ativa'
  loop
    rg := regra_efetiva(r.igreja_id, 'celebracoes_semana');
    continue when not coalesce(rg.ativa, false);
    v_quando := r.semana::timestamp at time zone r.fuso + make_interval(mins => rg.offset_min);
    continue when v_quando > now() or v_quando < now() - interval '6 hours';
    select jsonb_build_object('lista', string_agg(ce.nome || ' ' || ce.detalhe || ' (' || to_char(ce.data, 'DD/MM') || ')', ', ' order by ce.data, ce.nome))
      into v_vars from celebracoes_celula(r.celula_id, r.semana) ce where ce.pessoa_id <> r.lider_id;
    continue when v_vars->>'lista' is null;
    perform notificar(r.lider_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      '/app/celula/' || r.celula_id, rg.codigo || ':' || r.celula_id || ':' || r.semana, v_quando);
    n := n + 1;
  end loop;

  return n;
end $$;

-- ---------------------------------------------------------------------
-- Segurança
-- ---------------------------------------------------------------------
alter table celulas_parametros enable row level security;
alter table encontro_oracoes enable row level security;
alter table supervisao_visitas enable row level security;

create policy parametros_leitura on celulas_parametros for select using (tem_permissao(igreja_id, '{celulas.ver,celulas.editar}'));
create policy parametros_escrita on celulas_parametros for all using (tem_permissao(igreja_id, '{celulas.editar}'))
  with check (tem_permissao(igreja_id, '{celulas.editar}'));

-- Oração: quem escreveu, o líder, a supervisão da rede e o pastoral. Secretaria não.
create or replace function le_oracao(p_encontro uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from encontros e join celulas c on c.id = e.celula_id
    where e.id = p_encontro and (
      c.estrutura_id in (select minhas_estruturas()) or tem_permissao(c.igreja_id, '{pessoas.cuidar}')
      or exists (select 1 from celula_participantes cp where cp.celula_id = c.id and cp.pessoa_id = minha_pessoa_id()
                 and cp.funcao = 'lider' and cp.ate is null)))
$$;
create policy oracoes_leitura on encontro_oracoes for select using (autor_id = minha_pessoa_id() or le_oracao(encontro_id));

-- A visita é conversa da supervisão: o líder não lê pelo sistema
create policy visitas_supervisao on supervisao_visitas for all using (supervisiona_celula(celula_id)) with check (supervisiona_celula(celula_id));

do $$
declare f text;
begin
  foreach f in array array[
    'marcar_retornos(uuid)', 'participante_integrado()', 'celebracoes_celula(uuid, date, integer)', 'supervisor_da_celula(uuid)',
    'comparar_celulas(uuid[], text, integer)', 'gerar_lembretes_celulas()']
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant all on celulas_parametros, encontro_oracoes, supervisao_visitas, celula_faltosos, celulas_termometro to service_role;
