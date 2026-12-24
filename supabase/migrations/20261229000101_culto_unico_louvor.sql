-- =====================================================================
-- Ministérios: o culto passa a ser um só. Cada ministério continua com a
-- própria escala (compromissos), mas todas apontam pro mesmo culto, que
-- guarda paleta, roupa e a ordem minuto a minuto.
-- Louvor: compasso, cifra escrita, letra, mapa, áudios, histórico e
-- confirmação do ensaio separada do culto.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Culto único
-- ---------------------------------------------------------------------
create table cultos (
  id             uuid primary key default gen_random_uuid(),
  igreja_id      uuid not null references igrejas(id) on delete cascade,
  tipo           tipo_compromisso not null default 'culto' check (tipo in ('culto', 'evento')),
  evento_id      uuid references eventos(id) on delete set null,
  titulo         text not null,
  previsto_para  timestamptz not null,   -- horário original: a agenda fixa reconhece o culto mesmo depois de remarcado
  inicio         timestamptz not null,
  fim            timestamptz not null,
  local          text,
  cancelado      boolean not null default false,
  paleta         text[] not null default '{}' check (cardinality(paleta) <= 6 and array_to_string(paleta, ',') ~ '^(#[0-9a-fA-F]{6}(,#[0-9a-fA-F]{6})*)?$'),
  roupa          text,
  referencias    text[] not null default '{}' check (cardinality(referencias) <= 6),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (fim > inicio)
);
create unique index cultos_unico on cultos (igreja_id, tipo, previsto_para, coalesce(evento_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index cultos_inicio_idx on cultos (igreja_id, inicio);
create trigger cultos_updated_at before update on cultos for each row execute function set_updated_at();

alter table compromissos add column culto_id uuid references cultos(id) on delete set null;
alter table compromissos add column previsto_para timestamptz;
update compromissos set previsto_para = inicio;
create index compromissos_culto_idx on compromissos (culto_id);
create index compromissos_previsto_idx on compromissos (modelo_id, previsto_para);

-- Todo culto ou evento criado por um ministério entra no culto da igreja naquele horário,
-- ou abre um. Os horários só precisam se cruzar: a recepção chega antes do louvor.
-- A agenda fixa procura pelo horário original e acompanha se a igreja remarcou.
create or replace function ligar_ao_culto() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_igreja uuid;
  v cultos;
begin
  new.previsto_para := coalesce(new.previsto_para, new.inicio);
  if new.tipo not in ('culto', 'evento') or new.culto_id is not null then return new; end if;
  select igreja_id into v_igreja from ministerios where id = new.ministerio_id;
  for tentativa in 1..2 loop
    select * into v from cultos cu
    where cu.igreja_id = v_igreja and cu.tipo = new.tipo and cu.evento_id is not distinct from new.evento_id
      and case when new.modelo_id is not null then tstzrange(cu.previsto_para, cu.previsto_para + (cu.fim - cu.inicio))
               else tstzrange(cu.inicio, cu.fim) end && tstzrange(new.inicio, new.fim)
    order by abs(extract(epoch from case when new.modelo_id is not null then cu.previsto_para else cu.inicio end - new.inicio)), cu.id limit 1;
    exit when found;
    insert into cultos (igreja_id, tipo, evento_id, titulo, previsto_para, inicio, fim, local)
    values (v_igreja, new.tipo, new.evento_id, new.titulo, new.inicio, new.inicio, new.fim, new.local)
    on conflict do nothing;
  end loop;
  new.culto_id := v.id;
  if new.modelo_id is not null then
    if v.cancelado then new.cancelado := true; end if;
    new.inicio := new.inicio + (v.inicio - v.previsto_para);
    new.fim := new.fim + (v.inicio - v.previsto_para);
  end if;
  return new;
end $$;
create trigger ligar_ao_culto before insert on compromissos for each row execute function ligar_ao_culto();

-- Mudou o culto, mudou pra todo mundo. A equipe que chega antes continua chegando antes.
create or replace function culto_mudou() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update compromissos c set
    inicio = c.inicio + (new.inicio - old.inicio),
    fim = c.fim + (new.fim - old.fim),
    titulo = case when new.titulo <> old.titulo then new.titulo else c.titulo end,
    local = case when new.local is distinct from old.local then new.local else c.local end,
    cancelado = case when new.cancelado <> old.cancelado then new.cancelado else c.cancelado end
  where c.culto_id = new.id;
  return null;
end $$;
create trigger culto_mudou after update of inicio, fim, titulo, local, cancelado on cultos
  for each row when ((old.inicio, old.fim, old.titulo, old.local, old.cancelado) is distinct from (new.inicio, new.fim, new.titulo, new.local, new.cancelado))
  execute function culto_mudou();

-- Junta o que já existe pela mesma regra, sem mexer em horário. No dia, quem começa
-- mais tarde abre o culto: quem chega antes está se preparando.
do $$
declare c record; v uuid;
begin
  for c in
    select co.*, m.igreja_id from compromissos co join ministerios m on m.id = co.ministerio_id
    where co.tipo in ('culto', 'evento')
    order by (co.inicio at time zone 'America/Sao_Paulo')::date, co.cancelado, co.inicio desc, co.created_at
  loop
    select cu.id into v from cultos cu
    where cu.igreja_id = c.igreja_id and cu.tipo = c.tipo and cu.evento_id is not distinct from c.evento_id
      and tstzrange(cu.inicio, cu.fim) && tstzrange(c.inicio, c.fim)
    order by abs(extract(epoch from cu.inicio - c.inicio)), cu.id limit 1;
    if v is null then
      insert into cultos (igreja_id, tipo, evento_id, titulo, previsto_para, inicio, fim, local, cancelado)
      values (c.igreja_id, c.tipo, c.evento_id, c.titulo, c.inicio, c.inicio, c.fim, c.local, c.cancelado) returning id into v;
    end if;
    update compromissos set culto_id = v where id = c.id;
  end loop;
end $$;

-- A agenda fixa não recria o culto que foi remarcado
create or replace function gerar_compromissos(p_dias integer default 45) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into compromissos (ministerio_id, modelo_id, tipo, titulo, inicio, fim, local)
  select x.ministerio_id, x.id, x.tipo, x.titulo, x.quando, x.quando + make_interval(mins => x.duracao_min), x.local
  from (
    select m.*, (d::date + m.horario) at time zone m.fuso as quando
    from agenda_modelos m
    join ministerios mi on mi.id = m.ministerio_id and mi.ativo
    cross join generate_series(current_date, current_date + p_dias, interval '1 day') d
    where m.ativo and extract(dow from d) = m.dia_semana
  ) x
  where x.quando > now()
    and not exists (select 1 from compromissos c where c.modelo_id = x.id and c.previsto_para = x.quando)
  order by (x.quando at time zone x.fuso)::date, x.quando desc   -- quem começa mais tarde abre o culto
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

-- Remarca ou cancela o culto de todos e avisa quem já estava escalado
create or replace function remarcar_culto(p_culto uuid, p_inicio timestamptz, p_fim timestamptz, p_titulo text, p_local text, p_cancelado boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  a cultos;
  rg regras_lembrete;
  v_vars jsonb;
  v_quando text := to_char(p_inicio at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI');
begin
  select * into a from cultos where id = p_culto for update;
  if not found then raise exception 'culto inexistente'; end if;
  update cultos set inicio = p_inicio, fim = p_fim, titulo = p_titulo, local = p_local, cancelado = p_cancelado where id = p_culto;
  if p_inicio = a.inicio and p_local is not distinct from a.local and p_cancelado = a.cancelado then return; end if;
  if greatest(a.inicio, p_inicio) < now() or (a.cancelado and p_cancelado) then return; end if;
  rg := regra_efetiva(a.igreja_id, 'culto_mudou');
  if not coalesce(rg.ativa, false) then return; end if;
  v_vars := jsonb_build_object('titulo', a.titulo, 'mudanca', case
    when p_cancelado then 'O culto de ' || to_char(a.inicio at time zone 'America/Sao_Paulo', 'DD/MM') || ' foi cancelado.'
    else 'Agora é ' || v_quando || coalesce(', ' || p_local, '') || '.' end);
  perform notificar(x.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars), '/app/escala',
                    rg.codigo || ':' || p_culto || ':' || extract(epoch from clock_timestamp()) || ':' || x.pessoa_id)
  from (select distinct e.pessoa_id from escalas e join compromissos c on c.id = e.compromisso_id
        where c.culto_id = p_culto and c.escala_status = 'publicada' and e.status <> 'recusado') x;
end $$;

-- ---------------------------------------------------------------------
-- Ordem do culto, com nota por equipe
-- ---------------------------------------------------------------------
create table culto_itens (
  id           uuid primary key default gen_random_uuid(),
  culto_id     uuid not null references cultos(id) on delete cascade,
  ordem        smallint not null,
  titulo       text not null,
  duracao_min  smallint not null check (duracao_min between 1 and 600),
  conduz       text,
  unique (culto_id, ordem) deferrable initially deferred
);
create table culto_notas (
  item_id        uuid not null references culto_itens(id) on delete cascade,
  ministerio_id  uuid not null references ministerios(id) on delete cascade,
  texto          text not null,
  primary key (item_id, ministerio_id)
);

-- O horário sai da soma das durações: mexeu num bloco, o resto se ajusta
create view culto_ordem with (security_invoker = true) as
select i.*, cu.inicio + make_interval(mins => (coalesce(sum(i.duracao_min) over (partition by i.culto_id order by i.ordem
         rows between unbounded preceding and 1 preceding), 0))::int) as comeca
from culto_itens i join cultos cu on cu.id = i.culto_id;

create or replace function ordenar_culto(p_culto uuid, p_itens uuid[]) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from cultos where id = p_culto for update;
  -- Alguém incluiu ou apagou um item enquanto a pessoa arrastava: a tela precisa recarregar
  if (select array_agg(id order by id) from culto_itens where culto_id = p_culto) is distinct from (select array_agg(x order by x) from unnest(p_itens) x) then
    return false;
  end if;
  update culto_itens i set ordem = o.n from unnest(p_itens) with ordinality o(id, n) where i.id = o.id;
  return true;
end $$;

-- Começa a ordem copiando a de outro culto da mesma igreja, com as notas
create or replace function copiar_ordem_culto(p_de uuid, p_para uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from cultos where id = p_para for update;
  if exists (select 1 from culto_itens where culto_id = p_para)
     or (select igreja_id from cultos where id = p_de) is distinct from (select igreja_id from cultos where id = p_para) then return false; end if;
  insert into culto_itens (culto_id, ordem, titulo, duracao_min, conduz)
  select p_para, ordem, titulo, duracao_min, conduz from culto_itens where culto_id = p_de;
  insert into culto_notas (item_id, ministerio_id, texto)
  select novo.id, n.ministerio_id, n.texto from culto_notas n
  join culto_itens velho on velho.id = n.item_id and velho.culto_id = p_de
  join culto_itens novo on novo.culto_id = p_para and novo.ordem = velho.ordem;
  return true;
end $$;

-- ---------------------------------------------------------------------
-- Quem pode assumir uma vaga: sabe a função, está livre e abaixo do limite
-- ---------------------------------------------------------------------
create or replace function substitutos_escala(p_escala uuid) returns table (pessoa_id uuid, nome text, telefone text, no_mes integer)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.telefone, q.n
  from escalas e
  join compromissos c on c.id = e.compromisso_id
  join ministerios mi on mi.id = c.ministerio_id
  join membro_funcoes mf on mf.funcao_id = e.funcao_id
  join ministerio_membros mm on mm.ministerio_id = mf.ministerio_id and mm.pessoa_id = mf.pessoa_id and mm.status = 'ativo'
  join pessoas p on p.id = mf.pessoa_id
  cross join lateral (
    select count(*)::int as n from escalas e2 join compromissos c2 on c2.id = e2.compromisso_id
    where e2.pessoa_id = p.id and c2.ministerio_id = c.ministerio_id and e2.status <> 'recusado' and not c2.cancelado
      and date_trunc('month', c2.inicio at time zone 'America/Sao_Paulo') = date_trunc('month', c.inicio at time zone 'America/Sao_Paulo')) q
  where e.id = p_escala and q.n < mi.max_escalas_mes
    and not indisponivel(p.id, c.ministerio_id, (c.inicio at time zone 'America/Sao_Paulo')::date)
    and not exists (select 1 from escalas e3 where e3.compromisso_id = c.id and e3.pessoa_id = p.id)
    and not exists (select 1 from conflitos_horario(p.id, c.id))
  order by q.n, mf.principal desc, p.nome
$$;

-- ---------------------------------------------------------------------
-- Louvor
-- ---------------------------------------------------------------------
alter table musicas
  add column compasso text check (compasso ~ '^[1-9][0-9]?/(2|4|8|16)$'),
  add column cifra text,    -- acordes em cima da letra, no tom_original; a troca de tom é feita na tela
  add column letra text,
  add column mapa text[] not null default '{}';   -- Intro, Verso, Refrão...

create table musica_anexos (
  id          uuid primary key default gen_random_uuid(),
  musica_id   uuid not null references musicas(id) on delete cascade,
  tipo        text not null default 'audio' check (tipo in ('audio', 'arquivo')),
  nome        text not null,               -- "Guia soprano", "VS"
  url         text not null check (url ~ '^https://'),
  ordem       smallint not null default 0,
  created_at  timestamptz not null default now()
);
create index musica_anexos_idx on musica_anexos (musica_id, ordem);

-- Há quanto tempo cada música não é tocada, pra ver na hora de montar o repertório
create view musicas_uso with (security_invoker = true) as
select m.id as musica_id, m.ministerio_id, max(c.inicio) as ultima_vez,
       floor(extract(epoch from now() - max(c.inicio)) / 604800)::int as semanas,
       count(c.id) filter (where c.inicio > now() - interval '1 year')::int as vezes_no_ano
from musicas m
left join (repertorio_itens r join compromissos c on c.id = r.compromisso_id and c.inicio <= now() and not c.cancelado and c.tipo in ('culto', 'evento'))
  on r.musica_id = m.id
group by m.id;

-- ---------------------------------------------------------------------
-- Ensaio: confirmação separada do culto
-- ---------------------------------------------------------------------
create table ensaio_respostas (
  compromisso_id  uuid not null references compromissos(id) on delete cascade,
  pessoa_id       uuid not null references pessoas(id) on delete cascade,
  vai             boolean not null,
  motivo          text,
  respondida_em   timestamptz not null default now(),
  primary key (compromisso_id, pessoa_id),
  check (vai or motivo is not null)
);

-- Quem está escalado no culto do ensaio. Ensaio avulso é pra todo mundo ativo.
create or replace function esperados_ensaio(p_compromisso uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select e.pessoa_id from compromissos c join compromissos alvo on alvo.id = c.ensaio_para_id and alvo.escala_status = 'publicada'
  join escalas e on e.compromisso_id = alvo.id and e.status <> 'recusado'
  where c.id = p_compromisso and c.tipo = 'ensaio'
  union
  select mm.pessoa_id from compromissos c join ministerio_membros mm on mm.ministerio_id = c.ministerio_id and mm.status = 'ativo'
  where c.id = p_compromisso and c.tipo = 'ensaio' and c.ensaio_para_id is null
$$;

-- ---------------------------------------------------------------------
-- Avisos
-- ---------------------------------------------------------------------
update regras_lembrete set corpo = '{pessoa} não pode em {titulo} ({data}) como {funcao}. Motivo: {motivo}. Escolhe um substituto.'
where igreja_id is null and codigo = 'escala_recusada';
insert into regras_lembrete (igreja_id, codigo, offset_min, titulo, corpo) values
  (null, 'culto_mudou',         0, 'Mudou: {titulo}',         '{mudanca}'),
  (null, 'ensaio_confirmar', -2880, 'Você vai no ensaio?',     '{titulo} em {data}, {hora}. Confirma no app.'),
  (null, 'ensaio_recusado',     0, 'Vai faltar no ensaio',    '{pessoa} não vai em {titulo} ({data}). Motivo: {motivo}.');

create or replace function gerar_lembretes_ministerios() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer := 0;
  r record;
  rg regras_lembrete;
  v_vars jsonb;
  v_quando timestamptz;
  v_url text;
begin
  perform gerar_compromissos(45);

  -- Escala publicada: cada escalado recebe uma vez
  for r in
    select c, mi.igreja_id, e.id as escala_id, e.pessoa_id, f.nome as funcao
    from compromissos c
    join ministerios mi on mi.id = c.ministerio_id
    join escalas e on e.compromisso_id = c.id and e.status <> 'recusado'
    join ministerio_funcoes f on f.id = e.funcao_id
    where c.escala_status = 'publicada' and not c.cancelado and c.inicio > now()
      and c.escala_publicada_em > now() - interval '2 days'
  loop
    rg := regra_efetiva(r.igreja_id, 'escala_publicada');
    continue when not coalesce(rg.ativa, false);
    v_vars := vars_compromisso(r.c, jsonb_build_object('funcao', r.funcao));
    perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      '/ministerios/minha-escala', rg.codigo || ':' || r.escala_id || ':' || r.pessoa_id);
    n := n + 1;
  end loop;

  -- Antes do compromisso: pedir confirmação, lembrar o escalado, vaga pro líder
  for r in
    select c, mi.igreja_id, mi.id as ministerio_id, mi.usa_repertorio, e.id as escala_id, e.pessoa_id,
           e.status, f.nome as funcao, f.nome ilike 'ministr%' as ministro
    from compromissos c
    join ministerios mi on mi.id = c.ministerio_id
    join escalas e on e.compromisso_id = c.id and e.status <> 'recusado'
    join ministerio_funcoes f on f.id = e.funcao_id
    where c.escala_status = 'publicada' and not c.cancelado
      and c.inicio between now() and now() + interval '4 days'
  loop
    v_vars := vars_compromisso(r.c, jsonb_build_object('funcao', r.funcao));
    v_url := '/ministerios/minha-escala';

    rg := regra_efetiva(r.igreja_id, case when r.status = 'pendente' then 'escala_confirmar' else 'escala_lembrete' end);
    if coalesce(rg.ativa, false) then
      v_quando := (r.c).inicio + make_interval(mins => rg.offset_min);
      if v_quando <= now() and v_quando > now() - interval '6 hours' then
        perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                          v_url, rg.codigo || ':' || r.escala_id || ':' || r.pessoa_id, v_quando);
        n := n + 1;
      end if;
    end if;

    if r.status = 'pendente' then
      rg := regra_efetiva(r.igreja_id, 'escala_vaga_lider');
      v_quando := (r.c).inicio + make_interval(mins => coalesce(rg.offset_min, 0));
      if coalesce(rg.ativa, false) and v_quando <= now() and v_quando > now() - interval '6 hours' then
        n := n + notificar_lideres(r.ministerio_id, rg, v_vars, '/ministerios/compromissos/' || (r.c).id,
                                   r.escala_id::text, v_quando);
      end if;
    end if;

    -- Ministro ainda não enviou o repertório
    if r.usa_repertorio and r.ministro and (r.c).repertorio_status = 'rascunho' then
      rg := regra_efetiva(r.igreja_id, 'repertorio_pendente');
      v_quando := (r.c).inicio + make_interval(mins => coalesce(rg.offset_min, 0));
      if coalesce(rg.ativa, false) and v_quando <= now() and v_quando > now() - interval '6 hours' then
        perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                          '/ministerios/compromissos/' || (r.c).id, rg.codigo || ':' || (r.c).id || ':' || r.pessoa_id, v_quando);
        n := n + 1;
      end if;
    end if;
  end loop;

  -- Ensaio: pede a confirmação dois dias antes e lembra no dia quem não disse que falta
  for r in
    select c, mi.igreja_id, p as pessoa_id, er.vai
    from compromissos c
    join ministerios mi on mi.id = c.ministerio_id
    cross join lateral esperados_ensaio(c.id) p
    left join ensaio_respostas er on er.compromisso_id = c.id and er.pessoa_id = p
    where c.tipo = 'ensaio' and not c.cancelado and c.inicio between now() and now() + interval '4 days'
      and er.vai is distinct from false
  loop
    v_vars := vars_compromisso(r.c);
    for rg in select (regra_efetiva(r.igreja_id, x)).* from unnest(case when r.vai is null then array['ensaio_confirmar', 'ensaio_lembrete'] else array['ensaio_lembrete'] end) x loop
      continue when rg.id is null or not rg.ativa;
      v_quando := (r.c).inicio + make_interval(mins => rg.offset_min);
      continue when v_quando > now() or v_quando < now() - interval '6 hours';
      perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                        '/ministerios/compromissos/' || (r.c).id, rg.codigo || ':' || (r.c).id || ':' || r.pessoa_id, v_quando);
      n := n + 1;
    end loop;
  end loop;

  -- Não vai no ensaio: avisa a liderança
  for r in
    select c, mi.igreja_id, mi.id as ministerio_id, er.pessoa_id, er.motivo, p.nome
    from ensaio_respostas er
    join compromissos c on c.id = er.compromisso_id and not c.cancelado and c.inicio > now()
    join ministerios mi on mi.id = c.ministerio_id
    join pessoas p on p.id = er.pessoa_id
    where not er.vai and er.respondida_em > now() - interval '2 days'
  loop
    rg := regra_efetiva(r.igreja_id, 'ensaio_recusado');
    continue when not coalesce(rg.ativa, false);
    n := n + notificar_lideres(r.ministerio_id, rg, vars_compromisso(r.c, jsonb_build_object('pessoa', r.nome, 'motivo', r.motivo)),
                               '/ministerios/compromissos/' || (r.c).id, (r.c).id || ':' || r.pessoa_id);
  end loop;

  -- Repertório aprovado: avisa os escalados
  for r in
    select c, mi.igreja_id, e.pessoa_id
    from compromissos c
    join ministerios mi on mi.id = c.ministerio_id
    join escalas e on e.compromisso_id = c.id and e.status <> 'recusado'
    where c.repertorio_status = 'aprovado' and c.repertorio_aprovado_em > now() - interval '2 days'
      and not c.cancelado and c.inicio > now()
  loop
    rg := regra_efetiva(r.igreja_id, 'repertorio_publicado');
    continue when not coalesce(rg.ativa, false);
    v_vars := vars_compromisso(r.c);
    perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      '/ministerios/compromissos/' || (r.c).id, rg.codigo || ':' || (r.c).id || ':' || r.pessoa_id);
    n := n + 1;
  end loop;

  -- Recusa: avisa a liderança
  for r in
    select c, mi.igreja_id, mi.id as ministerio_id, e.id as escala_id, e.motivo_recusa, p.nome, f.nome as funcao
    from escalas e
    join compromissos c on c.id = e.compromisso_id
    join ministerios mi on mi.id = c.ministerio_id
    join pessoas p on p.id = e.pessoa_id
    join ministerio_funcoes f on f.id = e.funcao_id
    where e.status = 'recusado' and e.respondida_em > now() - interval '2 days' and c.inicio > now() and not c.cancelado
  loop
    rg := regra_efetiva(r.igreja_id, 'escala_recusada');
    continue when not coalesce(rg.ativa, false);
    v_vars := vars_compromisso(r.c, jsonb_build_object('pessoa', r.nome, 'funcao', r.funcao, 'motivo', coalesce(rtrim(r.motivo_recusa, '. '), 'não informado')));
    n := n + notificar_lideres(r.ministerio_id, rg, v_vars, '/ministerios/compromissos/' || (r.c).id, r.escala_id::text);
  end loop;

  -- Trocas: substituto e depois liderança
  for r in
    select t.id, t.status, t.substituto_id, c, mi.igreja_id, mi.id as ministerio_id,
           ps.nome as solicitante, f.nome as funcao
    from trocas t
    join escalas e on e.id = t.escala_id
    join compromissos c on c.id = e.compromisso_id
    join ministerios mi on mi.id = c.ministerio_id
    join pessoas ps on ps.id = t.solicitante_id
    join ministerio_funcoes f on f.id = e.funcao_id
    where t.status in ('aguardando_substituto', 'aguardando_lider') and t.updated_at > now() - interval '2 days'
  loop
    v_vars := vars_compromisso(r.c, jsonb_build_object('pessoa', r.solicitante, 'funcao', r.funcao));
    if r.status = 'aguardando_substituto' then
      rg := regra_efetiva(r.igreja_id, 'troca_pedida');
      continue when not coalesce(rg.ativa, false);
      perform notificar(r.substituto_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                        '/ministerios/minha-escala', rg.codigo || ':' || r.id);
      n := n + 1;
    else
      rg := regra_efetiva(r.igreja_id, 'troca_para_aprovar');
      continue when not coalesce(rg.ativa, false);
      n := n + notificar_lideres(r.ministerio_id, rg, v_vars, '/ministerios/compromissos/' || (r.c).id, r.id::text);
    end if;
  end loop;

  -- 2 faltas seguidas nos ensaios em que a pessoa era esperada
  for r in
    with ult as (
      select pc.pessoa_id, c.ministerio_id, pc.presente, c.id,
             row_number() over (partition by pc.pessoa_id, c.ministerio_id order by c.inicio desc) rn
      from presencas_compromisso pc join compromissos c on c.id = pc.compromisso_id
      where c.tipo = 'ensaio' and c.inicio > now() - interval '45 days'
    )
    select u.pessoa_id, u.ministerio_id, mi.igreja_id, p.nome, max(u.id::text) as ref
    from ult u join ministerios mi on mi.id = u.ministerio_id and mi.controla_presenca
    join pessoas p on p.id = u.pessoa_id
    where u.rn <= 2
    group by u.pessoa_id, u.ministerio_id, mi.igreja_id, p.nome
    having count(*) = 2 and not bool_or(u.presente)
  loop
    rg := regra_efetiva(r.igreja_id, 'ensaio_faltas');
    continue when not coalesce(rg.ativa, false);
    n := n + notificar_lideres(r.ministerio_id, rg, jsonb_build_object('pessoa', r.nome),
                               '/ministerios/' || r.ministerio_id || '/membros', r.ref || ':' || r.pessoa_id);
  end loop;

  -- Prazo de indisponibilidade: alguns dias antes do fechamento da escala do mês seguinte
  for r in
    select mi.id, mi.igreja_id, mi.dia_fechamento, mm.pessoa_id,
           make_date(extract(year from now() at time zone 'America/Sao_Paulo')::int,
                     extract(month from now() at time zone 'America/Sao_Paulo')::int, mi.dia_fechamento) as fecha
    from ministerios mi join ministerio_membros mm on mm.ministerio_id = mi.id and mm.status = 'ativo'
    where mi.ativo
  loop
    rg := regra_efetiva(r.igreja_id, 'indisponibilidade_prazo');
    continue when not coalesce(rg.ativa, false);
    v_quando := ((r.fecha::timestamp + time '09:00') at time zone 'America/Sao_Paulo') + make_interval(mins => rg.offset_min);
    continue when v_quando > now() or v_quando < now() - interval '6 hours';
    v_vars := jsonb_build_object('dia', extract(day from r.fecha)::int,
                                 'mes', to_char(r.fecha + interval '1 month', 'MM/YYYY'));
    perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      '/ministerios/disponibilidade', rg.codigo || ':' || r.id || ':' || r.fecha || ':' || r.pessoa_id, v_quando);
    n := n + 1;
  end loop;

  return n;
end $$;

-- ---------------------------------------------------------------------
-- Segurança: escrita só pelo servidor
-- ---------------------------------------------------------------------
create or replace function serve_na_igreja(p_igreja uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select tem_permissao(p_igreja, '{ministerios.ver,ministerios.editar}') or exists (
    select 1 from ministerio_membros mm join ministerios m on m.id = mm.ministerio_id
    where m.igreja_id = p_igreja and mm.pessoa_id = minha_pessoa_id() and mm.status <> 'saiu')
$$;

alter table cultos enable row level security;
alter table culto_itens enable row level security;
alter table culto_notas enable row level security;
alter table musica_anexos enable row level security;
alter table ensaio_respostas enable row level security;
create policy cultos_leitura on cultos for select using (serve_na_igreja(igreja_id));
create policy culto_itens_leitura on culto_itens for select using (exists (select 1 from cultos c where c.id = culto_id and serve_na_igreja(c.igreja_id)));
create policy culto_notas_leitura on culto_notas for select using (
  exists (select 1 from culto_itens i join cultos c on c.id = i.culto_id where i.id = item_id and serve_na_igreja(c.igreja_id)));
create policy musica_anexos_leitura on musica_anexos for select using (
  exists (select 1 from musicas m where m.id = musica_id and participa_ministerio(m.ministerio_id)));
create policy ensaio_respostas_leitura on ensaio_respostas for select using (
  pessoa_id = minha_pessoa_id() or exists (select 1 from compromissos c where c.id = compromisso_id and lidera_ministerio(minha_pessoa_id(), c.ministerio_id)));

do $$
declare f text;
begin
  foreach f in array array[
    'ligar_ao_culto()', 'culto_mudou()', 'gerar_compromissos(integer)', 'gerar_lembretes_ministerios()', 'ordenar_culto(uuid, uuid[])',
    'remarcar_culto(uuid, timestamptz, timestamptz, text, text, boolean)', 'copiar_ordem_culto(uuid, uuid)',
    'substitutos_escala(uuid)', 'esperados_ensaio(uuid)']
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant all on cultos, culto_itens, culto_notas, culto_ordem, musica_anexos, musicas_uso, ensaio_respostas to service_role;
