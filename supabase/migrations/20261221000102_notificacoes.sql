-- =====================================================================
-- Notificações push do app (Web Push) + motor de lembretes por regra.
-- Fluxo: cron chama gerar_lembretes() -> insere em notificacoes (idempotente
-- por chave) -> rota /api/cron/notificacoes envia as vencidas via Web Push.
-- As regras ficam em tabela: cada igreja liga/desliga e ajusta prazo e texto
-- sem deploy. igreja_id null = regra padrão da plataforma.
-- =====================================================================

create table push_inscricoes (
  id          uuid primary key default gen_random_uuid(),
  pessoa_id   uuid not null references pessoas(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now(),
  falhas      smallint not null default 0
);
create index push_inscricoes_pessoa_idx on push_inscricoes (pessoa_id);

create table notificacoes (
  id             uuid primary key default gen_random_uuid(),
  pessoa_id      uuid not null references pessoas(id) on delete cascade,
  tipo           text not null,            -- código da regra ou 'manual'
  titulo         text not null,
  corpo          text not null,
  url            text,                     -- tela que abre ao tocar
  chave          text unique,              -- idempotência: tipo:ref:pessoa
  agendada_para  timestamptz not null default now(),
  enviada_em     timestamptz,
  lida_em        timestamptz,
  created_at     timestamptz not null default now()
);
create index notificacoes_pendentes_idx on notificacoes (agendada_para) where enviada_em is null;
create index notificacoes_pessoa_idx on notificacoes (pessoa_id, created_at desc);

-- offset_min: minutos relativos ao início do encontro (negativo = antes) ou,
-- nas regras de atraso, ao fim do encontro / criação do acompanhamento.
create table regras_lembrete (
  id          uuid primary key default gen_random_uuid(),
  igreja_id   uuid references igrejas(id),
  codigo      text not null,
  ativa       boolean not null default true,
  offset_min  integer not null,
  titulo      text not null,
  corpo       text not null,                -- aceita {celula}, {data}, {hora}, {pessoa}, {estudo}
  unique nulls not distinct (igreja_id, codigo)
);

insert into regras_lembrete (igreja_id, codigo, offset_min, titulo, corpo) values
  (null, 'estudo_publicado',        0, 'Estudo da semana no ar',    '{estudo}. Já dá pra preparar a célula.'),
  (null, 'celula_estudo',       -2880, 'Célula em 2 dias',          'Estudo da semana: {estudo}. Já confirmou o anfitrião de {data}?'),
  (null, 'celula_convite',      -1440, 'Célula amanhã, {hora}',      'Hora de chamar a galera e os visitantes pra célula {celula}.'),
  (null, 'celula_checklist',     -180, 'Célula hoje às {hora}',      'Checklist: lanche, louvor, palavra, oração. Bora!'),
  (null, 'relatorio_lider',       720, 'Falta o relatório',          'Envia o relatório da célula {celula} de {data}. Leva 1 minuto.'),
  (null, 'relatorio_supervisor', 2880, 'Relatório atrasado',         'A célula {celula} ainda não enviou o relatório de {data}.'),
  (null, 'visitante_contato',       0, 'Visitante pra acompanhar',   'Liga pra {pessoa} hoje e convida pro culto.'),
  (null, 'faltas_seguidas',         0, 'Membro faltando',            '{pessoa} faltou nos 2 últimos encontros. Vale uma ligação.'),
  (null, 'aniversario_semana',  -1440, 'Aniversário na célula',      '{pessoa} faz aniversário em {data}. Prepara um carinho!');

-- Regra efetiva: a da igreja sobrepõe a padrão
create or replace function regra_efetiva(p_igreja uuid, p_codigo text) returns regras_lembrete
language sql stable security definer set search_path = public as $$
  select * from regras_lembrete
  where codigo = p_codigo and (igreja_id = p_igreja or igreja_id is null)
  order by igreja_id nulls last limit 1
$$;

create or replace function preencher(p_txt text, p_vars jsonb) returns text
language plpgsql immutable as $$
declare k text; r text := p_txt;
begin
  for k in select jsonb_object_keys(p_vars) loop
    r := replace(r, '{' || k || '}', coalesce(p_vars->>k, ''));
  end loop;
  return r;
end $$;

create or replace function notificar(
  p_pessoa uuid, p_tipo text, p_titulo text, p_corpo text, p_url text,
  p_chave text, p_quando timestamptz default now()
) returns void language sql security definer set search_path = public as $$
  insert into notificacoes (pessoa_id, tipo, titulo, corpo, url, chave, agendada_para)
  values (p_pessoa, p_tipo, p_titulo, p_corpo, p_url, p_chave, p_quando)
  on conflict (chave) do nothing
$$;

-- Próxima ocorrência do aniversário a partir de p_hoje (29/02 vira 28/02)
create or replace function proximo_aniversario(p_nasc date, p_hoje date) returns date
language plpgsql immutable as $$
declare y int := extract(year from p_hoje); d date;
begin
  for i in 0..1 loop
    begin
      d := make_date(y + i, extract(month from p_nasc)::int, extract(day from p_nasc)::int);
    exception when others then
      d := make_date(y + i, 2, 28);
    end;
    if d >= p_hoje then return d; end if;
  end loop;
  return d;
end $$;

-- ---------------------------------------------------------------------
-- Gera os lembretes de células. Roda a cada 15 min; só cria notificações
-- cujo horário já chegou (janela de 6h para não disparar lembrete velho).
-- ---------------------------------------------------------------------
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
       and r.inicio + make_interval(mins => r.duracao_min + rg.offset_min) <= now() then
      insert into notificacoes (pessoa_id, tipo, titulo, corpo, url, chave)
      select es.responsavel_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
             '/celulas/' || r.celula_id, rg.codigo || ':' || r.encontro_id || ':' || es.responsavel_id
      from estruturas es where es.id = r.estrutura_id and es.responsavel_id is not null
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

  -- Faltou nos 2 últimos encontros realizados (membros, não visitantes)
  for r in
    with ult as (
      select e.id, e.celula_id, row_number() over (partition by e.celula_id order by e.inicio desc) rn
      from encontros e where e.status = 'realizado' and e.inicio > now() - interval '30 days'
    )
    select cp.pessoa_id, cp.celula_id, c.igreja_id, p.nome, max(u.id::text) as ref,
           (select l.pessoa_id from celula_participantes l where l.celula_id = cp.celula_id
              and l.funcao = 'lider' and l.ate is null limit 1) as lider_id
    from celula_participantes cp
    join celulas c on c.id = cp.celula_id
    join pessoas p on p.id = cp.pessoa_id
    join ult u on u.celula_id = cp.celula_id and u.rn <= 2
    left join presencas_encontro pe on pe.encontro_id = u.id and pe.pessoa_id = cp.pessoa_id
    where cp.ate is null and cp.funcao in ('membro', 'frequentador', 'anfitriao')
    group by cp.pessoa_id, cp.celula_id, c.igreja_id, p.nome
    having count(*) = 2 and bool_and(coalesce(pe.presente, false) = false)
  loop
    continue when r.lider_id is null;
    rg := regra_efetiva(r.igreja_id, 'faltas_seguidas');
    continue when not coalesce(rg.ativa, false);
    v_vars := jsonb_build_object('pessoa', r.nome);
    -- chave pelo encontro mais recente: avisa uma vez por sequência
    perform notificar(r.lider_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      '/celulas/' || r.celula_id, rg.codigo || ':' || r.ref || ':' || r.pessoa_id);
    n := n + 1;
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

  return n;
end $$;

alter table push_inscricoes enable row level security;
alter table notificacoes enable row level security;
alter table regras_lembrete enable row level security;

create policy push_proprio on push_inscricoes for all
  using (pessoa_id = minha_pessoa_id()) with check (pessoa_id = minha_pessoa_id());
create policy notificacoes_proprias on notificacoes for select using (pessoa_id = minha_pessoa_id());
create policy notificacoes_lidas on notificacoes for update using (pessoa_id = minha_pessoa_id());
create policy regras_leitura on regras_lembrete for select using (true);
create policy regras_admin on regras_lembrete for all using (igreja_id is not null and tem_papel(igreja_id, '{}'))
  with check (igreja_id is not null and tem_papel(igreja_id, '{}'));

revoke execute on function gerar_lembretes_celulas() from public, anon, authenticated;
revoke execute on function gerar_encontros(integer) from public, anon, authenticated;
revoke execute on function notificar(uuid, text, text, text, text, text, timestamptz) from public, anon, authenticated;
