-- =====================================================================
-- Ministérios: ajustes com as respostas da Vida e Paz (2026-12-21)
-- - Cultos fixos quinta e domingo 19h30; ensaio não é fixo (avulso, normalmente terça)
-- - Projeção sai do Louvor e vai pro ministério de Mídia
-- - Troca entre membros e controle de presença no ensaio: desligados (flags por ministério)
-- - Sem período de teste: pessoa entra como 'ativo'
-- - Escala automática não coloca a mesma pessoa em dois ministérios no mesmo horário
-- =====================================================================

alter table ministerios
  add column permite_troca boolean not null default false,
  add column controla_presenca boolean not null default false;

alter table ministerio_membros alter column status set default 'ativo';

-- Conflito entre ministérios: usado pela escala automática e pelas telas
create or replace function conflitos_horario(p_pessoa uuid, p_compromisso uuid)
returns table (compromisso_id uuid, ministerio text, titulo text)
language sql stable security definer set search_path = public as $$
  select c3.id, mi.nome, c3.titulo
  from compromissos c
  join escalas e2 on e2.pessoa_id = p_pessoa and e2.status <> 'recusado'
  join compromissos c3 on c3.id = e2.compromisso_id and c3.id <> c.id and not c3.cancelado
  join ministerios mi on mi.id = c3.ministerio_id
  where c.id = p_compromisso and tstzrange(c3.inicio, c3.fim) && tstzrange(c.inicio, c.fim)
$$;
revoke execute on function conflitos_horario(uuid, uuid) from public, anon, authenticated;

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
        -- não pega quem já está escalado em outro ministério no mesmo horário
        and not exists (select 1 from escalas e2 join compromissos c3 on c3.id = e2.compromisso_id
                        where e2.pessoa_id = mf.pessoa_id and e2.status <> 'recusado' and not c3.cancelado
                          and c3.id <> c.id and tstzrange(c3.inicio, c3.fim) && tstzrange(c.inicio, c.fim))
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

  -- Ensaio: avisa quem está escalado no culto alvo (ou todo mundo ativo se avulso)
  for r in
    select c, mi.igreja_id, p.pessoa_id
    from compromissos c
    join ministerios mi on mi.id = c.ministerio_id
    cross join lateral (
      select e.pessoa_id from escalas e join compromissos alvo on alvo.id = e.compromisso_id
       where c.ensaio_para_id is not null and alvo.id = c.ensaio_para_id
         and alvo.escala_status = 'publicada' and e.status <> 'recusado'
      union
      select mm.pessoa_id from ministerio_membros mm
       where c.ensaio_para_id is null and mm.ministerio_id = c.ministerio_id and mm.status = 'ativo'
    ) p
    where c.tipo = 'ensaio' and not c.cancelado and c.inicio between now() and now() + interval '1 day'
  loop
    rg := regra_efetiva(r.igreja_id, 'ensaio_lembrete');
    continue when not coalesce(rg.ativa, false);
    v_quando := (r.c).inicio + make_interval(mins => rg.offset_min);
    continue when v_quando > now() or v_quando < now() - interval '6 hours';
    v_vars := vars_compromisso(r.c);
    perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      '/ministerios/compromissos/' || (r.c).id, rg.codigo || ':' || (r.c).id || ':' || r.pessoa_id, v_quando);
    n := n + 1;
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
    select c, mi.igreja_id, mi.id as ministerio_id, e.id as escala_id, p.nome, f.nome as funcao
    from escalas e
    join compromissos c on c.id = e.compromisso_id
    join ministerios mi on mi.id = c.ministerio_id
    join pessoas p on p.id = e.pessoa_id
    join ministerio_funcoes f on f.id = e.funcao_id
    where e.status = 'recusado' and e.respondida_em > now() - interval '2 days' and c.inicio > now()
  loop
    rg := regra_efetiva(r.igreja_id, 'escala_recusada');
    continue when not coalesce(rg.ativa, false);
    v_vars := vars_compromisso(r.c, jsonb_build_object('pessoa', r.nome, 'funcao', r.funcao));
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

-- Padrões novos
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
    (v_id, 'Bateria', 7, 1), (v_id, 'Som', 8, 1)
  on conflict (ministerio_id, nome) do nothing;

  if not exists (select 1 from agenda_modelos where ministerio_id = v_id) then
    insert into agenda_modelos (ministerio_id, tipo, titulo, dia_semana, horario, duracao_min) values
      (v_id, 'culto', 'Culto de domingo', 0, '19:30', 120),
      (v_id, 'culto', 'Culto de quinta',  4, '19:30', 120);
  end if;
  return v_id;
end $$;

create or replace function criar_ministerio_midia(p_igreja uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into ministerios (igreja_id, nome, slug, cor)
  values (p_igreja, 'Mídia', 'midia', '#0ea5e9')
  on conflict (igreja_id, slug) do update set nome = excluded.nome
  returning id into v_id;

  insert into ministerio_funcoes (ministerio_id, nome, ordem, vagas_padrao) values (v_id, 'Projeção', 1, 1)
  on conflict (ministerio_id, nome) do nothing;

  if not exists (select 1 from agenda_modelos where ministerio_id = v_id) then
    insert into agenda_modelos (ministerio_id, tipo, titulo, dia_semana, horario, duracao_min) values
      (v_id, 'culto', 'Culto de domingo', 0, '19:30', 120),
      (v_id, 'culto', 'Culto de quinta',  4, '19:30', 120);
  end if;
  return v_id;
end $$;
revoke execute on function criar_ministerio_midia(uuid) from public, anon, authenticated;

-- Migra o Louvor já criado com os padrões antigos (só o que ainda não foi usado)
do $$
declare l record; v_midia uuid;
begin
  for l in select id, igreja_id from ministerios where slug = 'louvor' loop
    -- agenda antiga (dom 19h, qua 19h30, ensaio sáb 16h) -> nova
    delete from compromissos c using agenda_modelos m
     where c.modelo_id = m.id and m.ministerio_id = l.id and c.inicio > now()
       and (m.dia_semana, m.horario) in ((0, '19:00'), (3, '19:30'), (6, '16:00'))
       and not exists (select 1 from escalas e where e.compromisso_id = c.id);
    update agenda_modelos set ativo = false
     where ministerio_id = l.id and (dia_semana, horario) in ((0, '19:00'), (3, '19:30'), (6, '16:00'));
    insert into agenda_modelos (ministerio_id, tipo, titulo, dia_semana, horario, duracao_min)
    select l.id, 'culto', t, d, '19:30', 120 from (values ('Culto de domingo', 0), ('Culto de quinta', 4)) v(t, d)
    where not exists (select 1 from agenda_modelos m where m.ministerio_id = l.id and m.ativo
                      and m.dia_semana = v.d and m.horario = '19:30');

    -- Projeção -> Mídia
    if exists (select 1 from ministerio_funcoes where ministerio_id = l.id and nome = 'Projeção') then
      v_midia := criar_ministerio_midia(l.igreja_id);
      insert into ministerio_membros (ministerio_id, pessoa_id, status)
      select distinct v_midia, mf.pessoa_id, 'ativo'::status_membro_ministerio from membro_funcoes mf
      join ministerio_funcoes f on f.id = mf.funcao_id and f.ministerio_id = l.id and f.nome = 'Projeção'
      on conflict do nothing;
      insert into membro_funcoes (ministerio_id, pessoa_id, funcao_id)
      select v_midia, mf.pessoa_id, (select id from ministerio_funcoes where ministerio_id = v_midia and nome = 'Projeção')
      from membro_funcoes mf join ministerio_funcoes f on f.id = mf.funcao_id and f.ministerio_id = l.id and f.nome = 'Projeção'
      on conflict do nothing;
      update ministerio_funcoes set ativa = false, vagas_padrao = 0 where ministerio_id = l.id and nome = 'Projeção';
    end if;

    update ministerio_membros set status = 'ativo' where ministerio_id = l.id and status = 'em_teste';
  end loop;
end $$;
