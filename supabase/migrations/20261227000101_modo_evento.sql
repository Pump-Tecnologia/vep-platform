-- =====================================================================
-- Modo Evento: o app inteiro vira um evento por vez, e quem está nele
-- recebe aviso antes de cada momento e quando a programação muda.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Em qual evento o app da pessoa está
-- ---------------------------------------------------------------------
-- Só guarda escolha. Sem linha, vale a regra automática de modo_evento_de().
-- ligado = entrou por conta própria; false = saiu, e o automático não puxa de volta.
create table modo_evento (
  pessoa_id   uuid not null references pessoas(id) on delete cascade,
  evento_id   uuid not null references eventos(id) on delete cascade,
  ligado      boolean not null,
  updated_at  timestamptz not null default now(),
  primary key (pessoa_id, evento_id)
);
create unique index modo_evento_um_por_vez on modo_evento (pessoa_id) where ligado;

-- Eventos em que a pessoa pode entrar: ingresso confirmado dela, de um filho ou que ela comprou.
-- vai = o ingresso é dela mesma.
create or replace function eventos_do_modo(p_pessoa uuid, p_agora timestamptz default now())
returns table (evento_id uuid, inicio timestamptz, vai boolean)
language sql stable security definer set search_path = public as $$
  select e.id, e.inicio, bool_or(i.pessoa_id = p_pessoa)
  from inscricoes i
  join pedidos p on p.id = i.pedido_id
  join eventos e on e.id = i.evento_id and e.status = 'publicado' and e.fim > p_agora
  where i.status = 'confirmada'
    and (i.pessoa_id = p_pessoa or p.comprador_id = p_pessoa
         or exists (select 1 from responsaveis r where r.menor_id = i.pessoa_id and r.responsavel_id = p_pessoa))
  group by e.id
$$;

-- 1. O evento que a pessoa escolheu, a qualquer momento antes do fim.
-- 2. Senão, entra sozinho 24h antes do início, só pra quem vai de fato e não saiu dele.
create or replace function modo_evento_de(p_pessoa uuid, p_agora timestamptz default now())
returns table (evento_id uuid, escolhido boolean)
language sql stable security definer set search_path = public as $$
  select e.evento_id, coalesce(m.ligado, false)
  from eventos_do_modo(p_pessoa, p_agora) e
  left join modo_evento m on m.pessoa_id = p_pessoa and m.evento_id = e.evento_id
  where m.ligado or (m.ligado is null and e.vai and e.inicio <= p_agora + interval '24 hours')
  order by coalesce(m.ligado, false) desc, e.inicio, e.evento_id
  limit 1
$$;

-- Entrar num evento tira a pessoa do outro. Devolve false se ela não tem ingresso confirmado.
create or replace function definir_modo_evento(p_pessoa uuid, p_evento uuid, p_ligado boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  -- Dois toques ao mesmo tempo não podem deixar dois eventos ligados
  perform 1 from pessoas where id = p_pessoa for update;
  if not exists (select 1 from eventos_do_modo(p_pessoa) e where e.evento_id = p_evento) then return false; end if;
  if p_ligado then
    delete from modo_evento where pessoa_id = p_pessoa and ligado and evento_id <> p_evento;
  end if;
  insert into modo_evento (pessoa_id, evento_id, ligado) values (p_pessoa, p_evento, p_ligado)
  on conflict (pessoa_id, evento_id) do update set ligado = excluded.ligado, updated_at = now();
  return true;
end $$;

-- ---------------------------------------------------------------------
-- Avisos durante o evento
-- ---------------------------------------------------------------------
-- "Começa em 15 min" não serve pra quem só pegou sinal à noite: depois disso não vira push.
alter table notificacoes add column expira_em timestamptz;

insert into regras_lembrete (igreja_id, codigo, offset_min, titulo, corpo) values
  (null, 'evento_momento', -15, '{titulo} às {hora}', 'Já vai começar. {local}'),
  (null, 'evento_mudanca',   0, 'Mudou: {titulo}',    '{mudanca}');

-- O que mudou na programação e ainda não foi avisado. Guarda como era ANTES da primeira
-- mexida: corrigir duas vezes vira um aviso só, e desfazer não avisa ninguém.
create table evento_mudancas (
  item_id      uuid primary key,             -- sem FK: o item pode ter sido apagado
  evento_id    uuid not null references eventos(id) on delete cascade,
  titulo       text not null,
  inicio_antes timestamptz not null,
  local_antes  text,
  so_equipe    boolean not null,
  mudou_em     timestamptz not null default now()
);

create or replace function programacao_mudou() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.inicio, new.local) is not distinct from (old.inicio, old.local) then return null; end if;
  -- Evento apagado leva a programação junto: aí não existe mais pra quem avisar
  if not exists (select 1 from eventos where id = old.evento_id and status = 'publicado') then return null; end if;
  insert into evento_mudancas (item_id, evento_id, titulo, inicio_antes, local_antes, so_equipe)
  values (old.id, old.evento_id, old.titulo, old.inicio, old.local, old.so_equipe)
  on conflict (item_id) do update set mudou_em = now();
  return null;
end $$;
create trigger programacao_mudou after update or delete on evento_programacao
  for each row execute function programacao_mudou();

-- Quem recebe um item: quem vai ao evento, ou só a equipe quando o item é interno
create or replace function publico_do_momento(p_evento uuid, p_so_equipe boolean) returns setof uuid
language sql stable security definer set search_path = public as $$
  select x.pessoa_id from (
    select i.pessoa_id from inscricoes i where not p_so_equipe and i.evento_id = p_evento and i.status = 'confirmada'
    union
    select q.pessoa_id from evento_equipe q where q.evento_id = p_evento
  ) x join pessoas pe on pe.id = x.pessoa_id and pe.auth_user_id is not null
$$;

create or replace function gerar_avisos_evento(p_agora timestamptz default now()) returns integer
language plpgsql security definer set search_path = public as $$
declare
  c_fuso constant text := 'America/Sao_Paulo';
  n integer := 0;
  k integer;
  r record;
  rg regras_lembrete;
  v_vars jsonb;
  v_mudanca text;
begin
  -- 1. Mudanças, 3 minutos depois da última mexida pra quem edita terminar
  for r in
    delete from evento_mudancas m using eventos e
    where e.id = m.evento_id and m.mudou_em <= p_agora - interval '3 minutes'
    returning m.*, e.igreja_id, e.status as evento_status
  loop
    declare a evento_programacao;
    begin
      select * into a from evento_programacao where id = r.item_id;
      continue when r.evento_status <> 'publicado';
      -- Voltou a ser como era, já passou, ou ainda está longe: quem abrir a programação vê certo
      continue when a.id is not null and (a.inicio, a.local) is not distinct from (r.inicio_antes, r.local_antes);
      continue when greatest(r.inicio_antes, a.inicio) <= p_agora;
      continue when least(r.inicio_antes, a.inicio) > p_agora + interval '24 hours';
      rg := regra_efetiva(r.igreja_id, 'evento_mudanca');
      continue when not coalesce(rg.ativa, false);
      v_mudanca := case
        when a.id is null then 'Não vai mais acontecer.'
        when a.inicio <> r.inicio_antes then
          'Agora ' || case when (a.inicio at time zone c_fuso)::date <> (r.inicio_antes at time zone c_fuso)::date
                             then 'dia ' || to_char(a.inicio at time zone c_fuso, 'DD/MM') || ', ' else '' end
          || 'às ' || to_char(a.inicio at time zone c_fuso, 'HH24:MI') || coalesce(', ' || a.local, '') || '.'
        when a.local is null then 'O local mudou. Confira com a equipe.'
        else 'Agora é em outro lugar: ' || a.local || '.' end;
      v_vars := jsonb_build_object('titulo', coalesce(a.titulo, r.titulo), 'mudanca', v_mudanca);
      insert into notificacoes (pessoa_id, tipo, titulo, corpo, url, chave, agendada_para, expira_em)
      select x, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars), '/app/eventos/' || r.evento_id,
             rg.codigo || ':' || r.item_id || ':' || extract(epoch from r.mudou_em) || ':' || x, p_agora, greatest(r.inicio_antes, a.inicio)
      from publico_do_momento(r.evento_id, coalesce(a.so_equipe, r.so_equipe)) x
      on conflict (chave) do nothing;
      get diagnostics k = row_count;
      n := n + k;
    end;
  end loop;

  -- 2. Já vai começar. Refeição fica de fora pra não virar barulho. A chave leva o horário:
  -- se o momento atrasar depois do aviso, avisa de novo na hora nova.
  for r in
    select pr.id, pr.evento_id, pr.titulo, pr.local, pr.inicio, pr.so_equipe, e.igreja_id
    from evento_programacao pr join eventos e on e.id = pr.evento_id and e.status = 'publicado'
    where pr.tipo <> 'refeicao' and pr.inicio > p_agora and pr.inicio <= p_agora + interval '1 day'
  loop
    rg := regra_efetiva(r.igreja_id, 'evento_momento');
    continue when not coalesce(rg.ativa, false);
    continue when r.inicio + make_interval(mins => rg.offset_min) > p_agora;
    v_vars := jsonb_build_object('titulo', r.titulo, 'hora', to_char(r.inicio at time zone c_fuso, 'HH24:MI'), 'local', r.local);
    insert into notificacoes (pessoa_id, tipo, titulo, corpo, url, chave, agendada_para, expira_em)
    select x, rg.codigo, preencher(rg.titulo, v_vars), trim(preencher(rg.corpo, v_vars)), '/app/eventos/' || r.evento_id,
           rg.codigo || ':' || r.id || ':' || extract(epoch from r.inicio) || ':' || x, p_agora, r.inicio + interval '10 minutes'
    from publico_do_momento(r.evento_id, r.so_equipe) x
    on conflict (chave) do nothing;
    get diagnostics k = row_count;
    n := n + k;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Segurança
-- ---------------------------------------------------------------------
alter table modo_evento enable row level security;
alter table evento_mudancas enable row level security;   -- só service role
create policy modo_evento_proprio on modo_evento for select using (pessoa_id = minha_pessoa_id());

do $$
declare f text;
begin
  foreach f in array array[
    'eventos_do_modo(uuid, timestamptz)', 'modo_evento_de(uuid, timestamptz)', 'definir_modo_evento(uuid, uuid, boolean)',
    'publico_do_momento(uuid, boolean)', 'gerar_avisos_evento(timestamptz)', 'programacao_mudou()']
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant all on modo_evento, evento_mudancas to service_role;
