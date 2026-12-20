-- =====================================================================
-- Lembretes push dos ministérios. Depende de 20261221000102_notificacoes
-- (notificacoes, regras_lembrete, notificar, preencher, regra_efetiva).
-- Rodado pelo cron /api/cron/ministerios; o envio do push fica com
-- /api/cron/notificacoes (envia tudo que estiver pendente na tabela).
--
-- offset_min: relativo ao início do compromisso (negativo = antes), exceto
-- as regras de evento (offset 0 = na hora em que acontece).
-- =====================================================================

insert into regras_lembrete (igreja_id, codigo, offset_min, titulo, corpo) values
  (null, 'escala_publicada',        0, 'Saiu a escala',               'Você está em {titulo} ({data}, {hora}) como {funcao}. Confirma no app.'),
  (null, 'escala_confirmar',    -4320, 'Confirma tua escala',         '{titulo} em {data}, {hora}. Ainda falta você confirmar ({funcao}).'),
  (null, 'escala_lembrete',     -1440, 'Amanhã você está escalado',   '{titulo}, {hora}, como {funcao}.'),
  (null, 'ensaio_lembrete',      -180, 'Ensaio hoje às {hora}',       '{titulo}. Chega no horário e com o repertório estudado.'),
  (null, 'repertorio_publicado',    0, 'Repertório no ar',            'Repertório de {titulo} ({data}) aprovado. Bora estudar!'),
  (null, 'repertorio_pendente', -4320, 'Falta o repertório',          'Monta o repertório de {titulo} ({data}). Você é o ministro.'),
  (null, 'escala_vaga_lider',   -2880, 'Escala incompleta',           '{titulo} ({data}) tem vaga sem confirmação: {funcao}.'),
  (null, 'escala_recusada',         0, 'Recusaram a escala',          '{pessoa} não pode em {titulo} ({data}) como {funcao}. Escolhe um substituto.'),
  (null, 'troca_pedida',            0, 'Pedido de troca',             '{pessoa} pediu pra você assumir {funcao} em {titulo} ({data}).'),
  (null, 'troca_para_aprovar',      0, 'Troca pra aprovar',           '{pessoa} trocou {funcao} em {titulo} ({data}). Aprova no app.'),
  (null, 'ensaio_faltas',           0, 'Faltas no ensaio',            '{pessoa} faltou nos 2 últimos ensaios.'),
  (null, 'indisponibilidade_prazo', -7200, 'Marca tuas datas',          'A escala de {mes} fecha dia {dia}. Marca no app os dias que você não pode.')
on conflict do nothing;

create or replace function vars_compromisso(c compromissos, p_extra jsonb default '{}') returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'titulo', c.titulo,
    'data', to_char(c.inicio at time zone 'America/Sao_Paulo', 'DD/MM'),
    'hora', to_char(c.inicio at time zone 'America/Sao_Paulo', 'HH24:MI')) || p_extra
$$;

-- Avisa líder e auxiliares ativos do ministério
create or replace function notificar_lideres(
  p_ministerio uuid, rg regras_lembrete, p_vars jsonb, p_url text, p_ref text, p_quando timestamptz default now()
) returns integer language plpgsql security definer set search_path = public as $$
declare n integer := 0; l record;
begin
  for l in select pessoa_id from ministerio_membros
           where ministerio_id = p_ministerio and funcao in ('lider', 'auxiliar') and status = 'ativo'
  loop
    perform notificar(l.pessoa_id, rg.codigo, preencher(rg.titulo, p_vars), preencher(rg.corpo, p_vars),
                      p_url, rg.codigo || ':' || p_ref || ':' || l.pessoa_id, p_quando);
    n := n + 1;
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
    from ult u join ministerios mi on mi.id = u.ministerio_id join pessoas p on p.id = u.pessoa_id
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

revoke execute on function gerar_lembretes_ministerios() from public, anon, authenticated;
revoke execute on function notificar_lideres(uuid, regras_lembrete, jsonb, text, text, timestamptz) from public, anon, authenticated;
