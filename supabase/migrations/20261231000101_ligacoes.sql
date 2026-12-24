-- =====================================================================
-- Ligações: a pessoa atravessa evento > célula > escola / ministério >
-- nova liderança. Jornada com datas, encaminhamento, indicação, funil da
-- igreja e radar de multiplicação.
-- Nada aqui é cadastro novo de "nível": tudo sai do que a pessoa já faz.
-- Erros de regra saem como "LIGACAO: ..." e podem ir pra tela.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Datas que hoje se perdem quando o cadastro muda
-- ---------------------------------------------------------------------
alter table pessoas
  add column batizado     boolean not null default false,
  add column batizado_em  date,                      -- vazio = batizado, mas ninguém lembra quando
  add column bairro       text,                      -- pra sugerir célula perto
  add constraint pessoas_batismo_ck check (batizado_em is null or batizado);

-- Quando deixou de ser visitante. Vazio = já entrou no sistema como membro.
alter table vinculos add column membro_desde date;
create or replace function vinculo_membro_desde() returns trigger language plpgsql as $$
begin
  if new.status <> 'membro' then new.membro_desde := null;
  elsif old.status <> 'membro' then new.membro_desde := coalesce(new.membro_desde, current_date); end if;
  return new;
end $$;
create trigger vinculo_membro_desde before update on vinculos
  for each row execute function vinculo_membro_desde();

alter table ministerio_membros add column saiu_em date;
create or replace function ministerio_saiu_em() returns trigger language plpgsql as $$
begin
  if new.status <> 'saiu' then
    new.saiu_em := null;
    if tg_op = 'UPDATE' and old.status = 'saiu' and new.desde = old.desde then new.desde := current_date; end if;   -- voltou a servir
  elsif tg_op = 'INSERT' or old.status <> 'saiu' then new.saiu_em := current_date; end if;
  return new;
end $$;
create trigger ministerio_saiu_em before insert or update of status on ministerio_membros
  for each row execute function ministerio_saiu_em();

-- Cada papel que a pessoa teve na célula. Trocar duas vezes no mesmo dia guarda só o último.
create table celula_funcoes (
  participante_id  uuid not null references celula_participantes(id) on delete cascade,
  desde            date not null,
  funcao           funcao_celula not null,
  primary key (participante_id, desde)
);
insert into celula_funcoes select id, desde, funcao from celula_participantes;

-- Guarda o papel e, quem passou de frequentador, vira membro da igreja (nunca rebaixa).
create or replace function celula_funcao_mudou() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.funcao <> old.funcao then
    insert into celula_funcoes values (new.id, case when tg_op = 'INSERT' then new.desde else greatest(new.desde, current_date) end, new.funcao)
    on conflict (participante_id, desde) do update set funcao = excluded.funcao;
    if new.ate is null and new.funcao <> 'frequentador' then
      insert into vinculos (pessoa_id, igreja_id, status) values (new.pessoa_id, celula_igreja(new.celula_id), 'membro')
      on conflict (pessoa_id, igreja_id) do update set status = 'membro' where vinculos.status <> 'membro';
    end if;
  end if;
  return null;
end $$;
create trigger celula_funcao_mudou after insert or update of funcao on celula_participantes
  for each row execute function celula_funcao_mudou();

-- ---------------------------------------------------------------------
-- Números ajustáveis. A meta de multiplicação pode mudar por rede.
-- ---------------------------------------------------------------------
alter table celulas_parametros
  add column frequente_presencas  smallint not null default 3 check (frequente_presencas between 1 and 20),
  add column multiplicar_membros  smallint not null default 12 check (multiplicar_membros between 3 and 200),
  add column multiplicar_escola   text not null default 'matriculado' check (multiplicar_escola in ('nao', 'matriculado', 'concluido'));
alter table estruturas add column meta_membros smallint check (meta_membros between 3 and 200);   -- vazio = herda de cima

create or replace function parametros_celulas(p_igreja uuid) returns celulas_parametros
language plpgsql stable security definer set search_path = public as $$
declare p celulas_parametros;
begin
  select * into p from celulas_parametros where igreja_id = p_igreja;
  if not found then
    p := (p_igreja, 2, 3, 70, 75, 30, 3, 2, 3, 12, 'matriculado');
  end if;
  return p;
end $$;

create or replace function meta_da_celula(p_celula uuid) returns smallint
language sql stable security definer set search_path = public as $$
  with recursive acima as (
    select e.pai_id, e.meta_membros, 1 as passo from estruturas e join celulas c on c.estrutura_id = e.id where c.id = p_celula
    union all
    select e.pai_id, e.meta_membros, a.passo + 1 from estruturas e join acima a on e.id = a.pai_id where a.passo < 20
  )
  select coalesce((select meta_membros from acima where meta_membros is not null order by passo limit 1),
                  (select (parametros_celulas(c.igreja_id)).multiplicar_membros from celulas c where c.id = p_celula))
$$;

-- ---------------------------------------------------------------------
-- Jornada: em que pé a pessoa está, com a data de cada passo.
-- Visitante > Frequente > Batizado > Escola > Ministério. A ordem é a do
-- desenho, mas ninguém é obrigado a seguir: cada passo tem a data dele.
-- ---------------------------------------------------------------------
create view pessoa_jornada with (security_invoker = true) as
select x.pessoa_id, x.igreja_id,
       -- quem já era membro não vira visitante por ir a um evento ou a outra célula
       case when x.visitou > x.membro_em or (x.vinculo = 'membro' and x.membro_em is null) then null else x.visitou end as visitante_em,
       least(x.frequencia, x.membro_em) as frequente_em,
       x.membro_em, coalesce(x.vinculo = 'membro', false) or x.membro_em is not null as membro,
       x.batizado, x.batizado_em, x.escola_em, x.cursando, x.concluiu_modulo_em, x.ministerio_em, x.celula_id, x.funcao
from (
  select b.pessoa_id, b.igreja_id, vi.status as vinculo, p.batizado, p.batizado_em, ce.celula_id, ce.funcao,
         least(pr.visita, ac.primeiro, ev.primeiro, fu.frequentador) as visitou,
         pr.frequencia, least(fu.membro, vi.membro_desde) as membro_em,
         least(es.primeira, tr.primeira) as escola_em, coalesce(es.cursando, false) as cursando,
         least(es.aprovada, tr.primeira) as concluiu_modulo_em, mi.desde as ministerio_em
  from (
    select pessoa_id, igreja_id from vinculos
    union select cp.pessoa_id, c.igreja_id from celula_participantes cp join celulas c on c.id = cp.celula_id
    union select m.pessoa_id, t.igreja_id from escola_matriculas m join escola_turmas t on t.id = m.turma_id
    union select mm.pessoa_id, m.igreja_id from ministerio_membros mm join ministerios m on m.id = mm.ministerio_id
    union select i.pessoa_id, e.igreja_id from inscricoes i join eventos e on e.id = i.evento_id join checkins k on k.inscricao_id = i.id
      where coalesce(i.igreja_origem_id, e.igreja_id) = e.igreja_id
  ) b
  join pessoas p on p.id = b.pessoa_id
  left join vinculos vi on vi.pessoa_id = b.pessoa_id and vi.igreja_id = b.igreja_id
  left join lateral (
    select cp.celula_id, cp.funcao from celula_participantes cp join celulas c on c.id = cp.celula_id
    where cp.pessoa_id = b.pessoa_id and cp.ate is null and c.igreja_id = b.igreja_id) ce on true
  cross join lateral (
    select min(y.dia) filter (where y.visitante) as visita,
           min(y.dia) filter (where y.n >= (parametros_celulas(b.igreja_id)).frequente_presencas) as frequencia
    from (select (e.inicio at time zone c.fuso)::date as dia, pe.visitante, row_number() over (order by e.inicio) as n
          from presencas_encontro pe join encontros e on e.id = pe.encontro_id join celulas c on c.id = e.celula_id
          where pe.pessoa_id = b.pessoa_id and pe.presente and c.igreja_id = b.igreja_id) y) pr
  cross join lateral (
    select min((a.created_at at time zone 'America/Sao_Paulo')::date) as primeiro from acompanhamentos a
    where a.pessoa_id = b.pessoa_id and a.igreja_id = b.igreja_id and a.motivo in ('visitante', 'interesse')) ac
  cross join lateral (
    select min((k.feito_em at time zone 'America/Sao_Paulo')::date) as primeiro
    from inscricoes i join eventos e on e.id = i.evento_id join checkins k on k.inscricao_id = i.id
    where i.pessoa_id = b.pessoa_id and e.igreja_id = b.igreja_id) ev
  cross join lateral (
    select min(f.desde) filter (where f.funcao = 'frequentador') as frequentador, min(f.desde) filter (where f.funcao <> 'frequentador') as membro
    from celula_funcoes f join celula_participantes cp on cp.id = f.participante_id join celulas c on c.id = cp.celula_id
    where cp.pessoa_id = b.pessoa_id and c.igreja_id = b.igreja_id) fu
  cross join lateral (
    select min((m.created_at at time zone t.fuso)::date) as primeira, min((m.decidida_em at time zone t.fuso)::date) filter (where m.status = 'aprovada') as aprovada,
           bool_or(m.status = 'ativa' and not t.encerrada) as cursando
    from escola_matriculas m join escola_turmas t on t.id = m.turma_id
    where m.pessoa_id = b.pessoa_id and t.igreja_id = b.igreja_id and m.status in ('ativa', 'aprovada', 'reprovada')) es
  -- fez a escola antes do app
  cross join lateral (
    select min(pt.concluida_em) as primeira from pessoa_trilha pt join escola_niveis n on n.trilha_etapa_id = pt.etapa_id
    where pt.pessoa_id = b.pessoa_id and n.igreja_id = b.igreja_id) tr
  cross join lateral (
    select min(mm.desde) as desde from ministerio_membros mm join ministerios m on m.id = mm.ministerio_id
    where mm.pessoa_id = b.pessoa_id and m.igreja_id = b.igreja_id and mm.status in ('ativo', 'em_teste')) mi
) x;

-- Tudo que já aconteceu com a pessoa, do mais novo pro mais antigo. Quem chama decide as igrejas.
-- Pedido de oração, nota e motivo de recusa ficam de fora de propósito.
create or replace function linha_do_tempo(p_pessoa uuid, p_igrejas uuid[])
returns table (dia date, tipo text, titulo text)
language sql stable security definer set search_path = public as $$
  select * from (
    select min((k.feito_em at time zone 'America/Sao_Paulo')::date), 'evento', 'Foi ao ' || e.nome
      from inscricoes i join eventos e on e.id = i.evento_id join checkins k on k.inscricao_id = i.id
     where i.pessoa_id = p_pessoa and e.igreja_id = any (p_igrejas) group by e.id
    union all
    select min((en.inicio at time zone c.fuso)::date), 'visita', 'Visitou a ' || c.nome
      from presencas_encontro pe join encontros en on en.id = pe.encontro_id join celulas c on c.id = en.celula_id
     where pe.pessoa_id = p_pessoa and pe.presente and pe.visitante and c.igreja_id = any (p_igrejas) group by c.id
    union all
    select (en.inicio at time zone c.fuso)::date, 'decisao', 'Decisão por Jesus na ' || c.nome
      from presencas_encontro pe join encontros en on en.id = pe.encontro_id join celulas c on c.id = en.celula_id
     where pe.pessoa_id = p_pessoa and pe.decidiu and c.igreja_id = any (p_igrejas)
    union all
    select f.desde, case when f.funcao in ('lider', 'lider_treinamento') then 'lideranca' else 'celula' end,
           case f.funcao when 'frequentador' then 'Começou a frequentar a ' when 'membro' then 'Membro da ' when 'anfitriao' then 'Anfitrião da '
                         when 'lider_treinamento' then 'Líder em treinamento na ' else 'Líder da ' end || c.nome
      from celula_funcoes f join celula_participantes cp on cp.id = f.participante_id join celulas c on c.id = cp.celula_id
     where cp.pessoa_id = p_pessoa and c.igreja_id = any (p_igrejas)
       and not (f.funcao = 'frequentador' and exists (   -- o relatório já conta essa chegada como visita
         select 1 from presencas_encontro pe join encontros en on en.id = pe.encontro_id
         where pe.pessoa_id = p_pessoa and pe.visitante and pe.presente and en.celula_id = c.id))
    union all
    select cp.ate, 'saida', 'Saiu da ' || c.nome
      from celula_participantes cp join celulas c on c.id = cp.celula_id
     where cp.pessoa_id = p_pessoa and cp.ate is not null and c.igreja_id = any (p_igrejas)
       and not exists (select 1 from celula_participantes o where o.pessoa_id = p_pessoa and o.id <> cp.id and o.desde between cp.ate and cp.ate + 1)
    union all
    select v.membro_desde, 'membro', 'Virou membro da igreja' from vinculos v
     where v.pessoa_id = p_pessoa and v.igreja_id = any (p_igrejas) and v.membro_desde is not null
    union all
    select p.batizado_em, 'batismo', 'Batismo' from pessoas p where p.id = p_pessoa and p.batizado_em is not null
    union all
    select pt.concluida_em, 'trilha', 'Concluiu ' || te.nome
      from pessoa_trilha pt join trilha_etapas te on te.id = pt.etapa_id
     where pt.pessoa_id = p_pessoa and pt.concluida_em is not null and te.igreja_id = any (p_igrejas)
       and not exists (select 1 from escola_niveis n join escola_turmas t on t.nivel_id = n.id join escola_matriculas m on m.turma_id = t.id
                       where n.trilha_etapa_id = te.id and m.pessoa_id = p_pessoa and m.status = 'aprovada')
    union all
    select d.desde, 'discipulado', 'Começou o discipulado com ' || p.nome
      from discipulados d join pessoas p on p.id = d.discipulador_id where d.discipulo_id = p_pessoa and d.igreja_id = any (p_igrejas)
    union all
    select (m.created_at at time zone t.fuso)::date, 'escola', 'Começou ' || n.nome
      from escola_matriculas m join escola_turmas t on t.id = m.turma_id join escola_niveis n on n.id = t.nivel_id
     where m.pessoa_id = p_pessoa and m.status <> 'pendente' and t.igreja_id = any (p_igrejas)
    union all
    select (m.decidida_em at time zone t.fuso)::date, 'escola', 'Concluiu ' || n.nome
      from escola_matriculas m join escola_turmas t on t.id = m.turma_id join escola_niveis n on n.id = t.nivel_id
     where m.pessoa_id = p_pessoa and m.status = 'aprovada' and m.decidida_em is not null and t.igreja_id = any (p_igrejas)
    union all
    select f.concluida_em, 'lideranca', 'Concluiu a ' || e.nome || ': pronto pra liderar'
      from escola_formados f join escolas e on e.id = f.escola_id
     where f.pessoa_id = p_pessoa and f.situacao <> 'ainda_nao' and e.igreja_id = any (p_igrejas)
    union all
    select mm.desde, 'ministerio', 'Começou a servir: ' || m.nome
      from ministerio_membros mm join ministerios m on m.id = mm.ministerio_id where mm.pessoa_id = p_pessoa and m.igreja_id = any (p_igrejas)
    union all
    select mm.saiu_em, 'saida', 'Deixou de servir: ' || m.nome
      from ministerio_membros mm join ministerios m on m.id = mm.ministerio_id
     where mm.pessoa_id = p_pessoa and mm.saiu_em is not null and m.igreja_id = any (p_igrejas)
  ) x (dia, tipo, titulo)
  order by dia desc, titulo
$$;

-- ---------------------------------------------------------------------
-- Evento > célula
-- ---------------------------------------------------------------------
alter table acompanhamentos
  add column evento_id        uuid references eventos(id) on delete set null,    -- veio encaminhado de um evento
  add column encaminhado_por  uuid references pessoas(id) on delete set null;
create index acompanhamentos_pessoa_idx on acompanhamentos (pessoa_id);

-- Inscritos sem célula. De outra igreja (igreja_origem_id) não entra: a célula é da igreja dela.
create or replace function fila_do_evento(p_evento uuid)
returns table (pessoa_id uuid, nome text, telefone text, idade integer, sexo sexo, bairro text, vinculo status_vinculo, compareceu boolean,
               acompanhamento_id uuid, situacao text, celula_id uuid, celula text)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.telefone, extract(year from age(p.data_nascimento))::int, p.sexo, p.bairro, v.status,
         exists (select 1 from checkins k where k.inscricao_id = i.id), a.id, a.situacao, c.id, c.nome
  from inscricoes i
  join eventos e on e.id = i.evento_id
  join pessoas p on p.id = i.pessoa_id
  left join vinculos v on v.pessoa_id = p.id and v.igreja_id = e.igreja_id
  left join lateral (select * from acompanhamentos x where x.pessoa_id = p.id and x.motivo in ('visitante', 'interesse')
                       and (x.status in ('aberto', 'em_andamento') or x.created_at >= e.inicio)   -- contato antigo já fechado não conta
                     order by x.status in ('aberto', 'em_andamento') desc, x.created_at desc limit 1) a on true
  left join celulas c on c.id = a.celula_id
  where i.evento_id = p_evento and i.status = 'confirmada' and coalesce(i.igreja_origem_id, e.igreja_id) = e.igreja_id
    and not exists (select 1 from celula_participantes cp where cp.pessoa_id = p.id and cp.ate is null and cp.funcao <> 'frequentador')
  order by a.id is not null, p.nome
$$;

-- Células que combinam com a pessoa: perto dela, com lugar e do perfil da rede
create or replace function sugerir_celulas(p_pessoa uuid, p_igreja uuid, p_bairro text default null, p_limite integer default 5)
returns table (celula_id uuid, nome text, dia_semana smallint, horario time, bairro text, membros integer, perto boolean, tem_lugar boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.nome, c.dia_semana, c.horario, c.bairro, m.n, x.perto, m.n < meta_da_celula(c.id)
  from pessoas p
  cross join lateral (select extract(year from age(p.data_nascimento))::int as idade, lower(trim(coalesce(nullif(trim(p_bairro), ''), p.bairro))) as bairro) eu
  join celulas c on c.igreja_id = p_igreja and c.status = 'ativa'
  cross join lateral (select coalesce(lower(trim(c.bairro)) = eu.bairro, false) as perto) x
  cross join lateral (select count(*)::int as n from celula_participantes cp where cp.celula_id = c.id and cp.ate is null and cp.funcao <> 'frequentador') m
  where p.id = p_pessoa and (c.sexo is null or p.sexo is null or c.sexo = p.sexo)
    and (eu.idade is null or eu.idade between coalesce(c.idade_min, 0) and coalesce(c.idade_max, 200))
  order by x.perto desc, m.n < meta_da_celula(c.id) desc, m.n, c.nome limit p_limite
$$;

-- Entra na fila do líder (motivo 'interesse', o mesmo da busca pública de célula) e avisa na hora.
-- Já encaminhada e ainda aberta: troca de célula em vez de duplicar.
create or replace function encaminhar_para_celula(p_pessoa uuid, p_celula uuid, p_por uuid, p_evento uuid default null, p_notas text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare c celulas; v_resp uuid; v_id uuid; rg regras_lembrete; v_vars jsonb;
begin
  select * into c from celulas where id = p_celula and status = 'ativa';
  if not found then raise exception 'LIGACAO: essa célula não está ativa'; end if;
  if exists (select 1 from celula_participantes where pessoa_id = p_pessoa and ate is null and funcao <> 'frequentador') then
    raise exception 'LIGACAO: essa pessoa já é de uma célula';
  end if;
  v_resp := coalesce((select pessoa_id from celula_participantes where celula_id = c.id and funcao = 'lider' and ate is null order by desde limit 1),
                     supervisor_da_celula(c.id));
  insert into vinculos (pessoa_id, igreja_id, status) values (p_pessoa, c.igreja_id, 'visitante') on conflict do nothing;
  insert into acompanhamentos (igreja_id, pessoa_id, celula_id, responsavel_id, motivo, evento_id, encaminhado_por, notas)
  values (c.igreja_id, p_pessoa, c.id, v_resp, 'interesse', p_evento, p_por, p_notas)
  on conflict (pessoa_id, motivo) where status in ('aberto', 'em_andamento') do update
    set igreja_id = excluded.igreja_id, celula_id = excluded.celula_id, responsavel_id = excluded.responsavel_id, encaminhado_por = excluded.encaminhado_por,
        evento_id = coalesce(excluded.evento_id, acompanhamentos.evento_id), notas = coalesce(excluded.notas, acompanhamentos.notas),
        status = 'aberto', ultimo_contato = null, retornou_em = null, prazo = excluded.prazo
    where acompanhamentos.celula_id is distinct from excluded.celula_id
  returning id into v_id;
  if v_id is null then raise exception 'LIGACAO: já foi encaminhada pra essa célula'; end if;
  rg := regra_efetiva(c.igreja_id, 'visitante_contato');
  if v_resp is not null and coalesce(rg.ativa, false) then
    v_vars := jsonb_build_object('pessoa', (select nome from pessoas where id = p_pessoa));
    -- mesma chave do cron no primeiro encaminhamento, pra não avisar duas vezes
    perform notificar(v_resp, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars), '/app/celula/acompanhamentos',
      rg.codigo || ':' || v_id || case when exists (select 1 from notificacoes where chave = rg.codigo || ':' || v_id) then ':' || c.id else '' end);
  end if;
  return v_id;
end $$;

-- Igual à de 20261226000101, mais o acompanhamento e o bairro
create or replace function unir_conta(p_solicitacao uuid, p_por uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s solicitacoes; nova pessoas; antiga pessoas;
begin
  select * into s from solicitacoes where id = p_solicitacao and tipo = 'conta' and status in ('aberta', 'em_andamento') for update;
  if not found then raise exception 'Esse pedido já foi resolvido'; end if;
  select * into nova from pessoas where id = s.pessoa_id for update;
  select * into antiga from pessoas where id = s.cadastro_id for update;
  if antiga.auth_user_id is not null then raise exception 'Esse cadastro já tem conta'; end if;
  if exists (select 1 from acessos where pessoa_id in (nova.id, antiga.id)) then
    raise exception 'Cadastro com acesso ao painel: crie o login em Configurações';
  end if;

  -- Uma inscrição ativa por evento: se os dois têm, alguém precisa olhar antes
  if exists (select 1 from inscricoes a join inscricoes b on b.evento_id = a.evento_id
             where a.pessoa_id = nova.id and b.pessoa_id = antiga.id and a.status <> 'cancelada' and b.status <> 'cancelada') then
    raise exception 'Os dois cadastros têm inscrição no mesmo evento';
  end if;
  update pedidos set comprador_id = antiga.id where comprador_id = nova.id;
  update inscricoes set pessoa_id = antiga.id where pessoa_id = nova.id;
  update notificacoes set pessoa_id = antiga.id where pessoa_id = nova.id;
  update push_inscricoes set pessoa_id = antiga.id where pessoa_id = nova.id;
  update responsaveis set responsavel_id = antiga.id where responsavel_id = nova.id and menor_id <> antiga.id;
  update asaas_clientes set pessoa_id = antiga.id where pessoa_id = nova.id
    and not exists (select 1 from asaas_clientes where pessoa_id = antiga.id);
  update solicitacoes set pessoa_id = antiga.id, status = case when id = s.id then 'concluida' else status end,
         responsavel_id = case when id = s.id then p_por else responsavel_id end
   where pessoa_id = nova.id;

  -- encaminhada pra uma célula antes de juntar os cadastros: o líder não perde a pessoa
  update acompanhamentos a set pessoa_id = antiga.id where a.pessoa_id = nova.id
    and not (a.status in ('aberto', 'em_andamento') and exists (
      select 1 from acompanhamentos b where b.pessoa_id = antiga.id and b.motivo = a.motivo and b.status in ('aberto', 'em_andamento')));

  -- Qualquer outro vínculo (célula, ministério...) impede a exclusão silenciosa
  if exists (select 1 from celula_participantes where pessoa_id = nova.id)
     or exists (select 1 from ministerio_membros where pessoa_id = nova.id)
     or exists (select 1 from escola_matriculas where pessoa_id = nova.id) then
    raise exception 'A conta nova já participa de célula, ministério ou escola: junte pelo painel';
  end if;
  delete from pessoas where id = nova.id;
  update pessoas set auth_user_id = nova.auth_user_id, email = coalesce(nova.email, email), cpf = coalesce(cpf, nova.cpf),
         data_nascimento = coalesce(data_nascimento, nova.data_nascimento), sexo = coalesce(sexo, nova.sexo), bairro = coalesce(bairro, nova.bairro)
   where id = antiga.id;
end $$;

-- ---------------------------------------------------------------------
-- Célula > escola ou ministério: o líder indica, quem cuida da área responde
-- ---------------------------------------------------------------------
create table indicacoes (
  id              uuid primary key default gen_random_uuid(),
  igreja_id       uuid not null references igrejas(id),
  pessoa_id       uuid not null references pessoas(id) on delete cascade,
  celula_id       uuid references celulas(id) on delete set null,
  escola_id       uuid references escolas(id) on delete cascade,
  ministerio_id   uuid references ministerios(id) on delete cascade,
  motivo          text check (length(motivo) <= 1000),
  indicado_por    uuid references pessoas(id) on delete set null,
  status          text not null default 'aberta' check (status in ('aberta', 'aceita', 'recusada')),
  resposta        text check (length(resposta) <= 1000),
  respondido_por  uuid references pessoas(id) on delete set null,
  respondido_em   timestamptz,
  created_at      timestamptz not null default now(),
  check (num_nonnulls(escola_id, ministerio_id) = 1)
);
create unique index indicacoes_aberta_uk on indicacoes (pessoa_id, coalesce(escola_id, ministerio_id)) where status = 'aberta';
create index indicacoes_fila_idx on indicacoes (igreja_id, status);

-- Quem tem uma permissão na igreja, pelo perfil de acesso
create or replace function pessoas_com_permissao(p_igreja uuid, p_permissao text) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct a.pessoa_id from acessos a join perfis pf on pf.id = a.perfil_id join igrejas i on i.organizacao_id = pf.organizacao_id
  where i.id = p_igreja and (a.igreja_id is null or a.igreja_id = p_igreja) and (pf.acesso_total or p_permissao = any (pf.permissoes))
$$;

create or replace function indicar_pessoa(p_pessoa uuid, p_celula uuid, p_escola uuid, p_ministerio uuid, p_por uuid, p_motivo text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_igreja uuid; v_id uuid; v_alvo text; rg regras_lembrete; v_vars jsonb; r record;
begin
  select c.igreja_id into v_igreja from celulas c join celula_participantes cp on cp.celula_id = c.id
   where c.id = p_celula and cp.pessoa_id = p_pessoa and cp.ate is null;
  if not found then raise exception 'LIGACAO: essa pessoa não é da célula'; end if;
  if p_escola is not null then
    select nome into v_alvo from escolas where id = p_escola and igreja_id = v_igreja and ativa;
    if exists (select 1 from escola_matriculas m join escola_turmas t on t.id = m.turma_id join escola_niveis n on n.id = t.nivel_id
               where m.pessoa_id = p_pessoa and n.escola_id = p_escola and m.status = 'ativa' and not t.encerrada) then
      raise exception 'LIGACAO: já está nessa escola';
    end if;
  else
    select nome into v_alvo from ministerios where id = p_ministerio and igreja_id = v_igreja and ativo;
    if exists (select 1 from ministerio_membros where pessoa_id = p_pessoa and ministerio_id = p_ministerio and status <> 'saiu') then
      raise exception 'LIGACAO: já serve nesse ministério';
    end if;
  end if;
  if v_alvo is null then raise exception 'LIGACAO: essa opção não está disponível nesta igreja'; end if;
  insert into indicacoes (igreja_id, pessoa_id, celula_id, escola_id, ministerio_id, motivo, indicado_por)
  values (v_igreja, p_pessoa, p_celula, p_escola, p_ministerio, nullif(btrim(p_motivo), ''), p_por)
  on conflict do nothing returning id into v_id;
  if v_id is null then raise exception 'LIGACAO: essa indicação já foi feita e espera resposta'; end if;

  rg := regra_efetiva(v_igreja, 'indicacao_nova');
  if coalesce(rg.ativa, false) then
    v_vars := jsonb_build_object('pessoa', (select nome from pessoas where id = p_pessoa), 'destino', v_alvo, 'celula', (select nome from celulas where id = p_celula));
    for r in
      select mm.pessoa_id as id from ministerio_membros mm where mm.ministerio_id = p_ministerio and mm.status = 'ativo' and mm.funcao in ('lider', 'auxiliar')
      union select x from pessoas_com_permissao(v_igreja, 'escola.editar') x where p_escola is not null
    loop
      continue when r.id = p_por;
      perform notificar(r.id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                        case when p_escola is null then '/painel/ministerios/' || p_ministerio else '/painel/escola' end, rg.codigo || ':' || v_id || ':' || r.id);
    end loop;
  end if;
  return v_id;
end $$;

-- Entrou na escola ou no ministério, por qualquer caminho: a indicação se cumpre sozinha
create or replace function cumprir_indicacao() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_escola uuid; v_ministerio uuid;
begin
  if tg_table_name = 'escola_matriculas' then
    if new.status <> 'ativa' then return null; end if;
    select n.escola_id into v_escola from escola_turmas t join escola_niveis n on n.id = t.nivel_id where t.id = new.turma_id;
  else
    if new.status not in ('ativo', 'em_teste') then return null; end if;
    v_ministerio := new.ministerio_id;
  end if;
  update indicacoes set status = 'aceita', respondido_em = now()
   where pessoa_id = new.pessoa_id and status = 'aberta' and (escola_id = v_escola or ministerio_id = v_ministerio);
  return null;
end $$;
create trigger matricula_cumpre_indicacao after insert or update of status on escola_matriculas
  for each row execute function cumprir_indicacao();
create trigger ministerio_cumpre_indicacao after insert or update of status on ministerio_membros
  for each row execute function cumprir_indicacao();

create or replace function indicacao_respondida() returns trigger
language plpgsql security definer set search_path = public as $$
declare rg regras_lembrete; v_vars jsonb;
begin
  rg := regra_efetiva(new.igreja_id, case new.status when 'aceita' then 'indicacao_aceita' else 'indicacao_recusada' end);
  if new.indicado_por is not null and coalesce(rg.ativa, false) then
    v_vars := jsonb_build_object('pessoa', (select nome from pessoas where id = new.pessoa_id),
      'destino', coalesce((select nome from escolas where id = new.escola_id), (select nome from ministerios where id = new.ministerio_id)));
    perform notificar(new.indicado_por, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      '/app/celula/' || new.celula_id, rg.codigo || ':' || new.id);
  end if;
  return null;
end $$;
create trigger indicacao_respondida after update of status on indicacoes
  for each row when (old.status = 'aberta' and new.status <> 'aberta') execute function indicacao_respondida();

-- Aceitar coloca a pessoa na turma ou no ministério. p_turma só vale pra escola.
create or replace function responder_indicacao(p_indicacao uuid, p_por uuid, p_aceitar boolean, p_resposta text default null, p_turma uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare i indicacoes;
begin
  select * into i from indicacoes where id = p_indicacao for update;
  if not found or i.status <> 'aberta' then raise exception 'LIGACAO: essa indicação já foi respondida'; end if;
  if not p_aceitar then
    update indicacoes set status = 'recusada', resposta = p_resposta, respondido_por = p_por, respondido_em = now() where id = i.id;
    return;
  end if;
  update indicacoes set resposta = p_resposta, respondido_por = p_por where id = i.id;
  if i.escola_id is not null then
    if not exists (select 1 from escola_turmas t join escola_niveis n on n.id = t.nivel_id where t.id = p_turma and n.escola_id = i.escola_id) then
      raise exception 'LIGACAO: escolha uma turma dessa escola';
    end if;
    perform matricular_aluno(p_turma, i.pessoa_id);
  else
    insert into ministerio_membros (ministerio_id, pessoa_id, status) values (i.ministerio_id, i.pessoa_id, 'ativo')
    on conflict (ministerio_id, pessoa_id) do update set status = 'ativo', funcao = 'membro' where ministerio_membros.status = 'saiu';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Funil por mês. As quatro primeiras colunas seguem a mesma turma de gente:
-- dos visitantes que chegaram no mês, quantos viraram membro, foram pra
-- escola e estão servindo HOJE. As "novos_" contam o que aconteceu no mês.
-- ---------------------------------------------------------------------
create or replace function funil_da_igreja(p_igrejas uuid[], p_meses integer default 6)
returns table (mes date, visitantes integer, viraram_membro integer, foram_escola integer, servindo integer,
               novos_membros integer, novos_escola integer, novos_ministerio integer, batismos integer)
language sql stable security definer set search_path = public as $$
  with j as materialized (select * from pessoa_jornada where igreja_id = any (p_igrejas)),
  m as (select (date_trunc('month', now() at time zone 'America/Sao_Paulo') - make_interval(months => g))::date as mes from generate_series(0, p_meses - 1) g)
  select m.mes,
         (count(*) filter (where v))::int, (count(*) filter (where v and j.membro_em is not null))::int,
         (count(*) filter (where v and j.escola_em is not null))::int, (count(*) filter (where v and j.ministerio_em is not null))::int,
         (count(*) filter (where date_trunc('month', j.membro_em) = m.mes))::int, (count(*) filter (where date_trunc('month', j.escola_em) = m.mes))::int,
         (count(*) filter (where date_trunc('month', j.ministerio_em) = m.mes))::int, (count(*) filter (where date_trunc('month', j.batizado_em) = m.mes))::int
  from m left join j on true cross join lateral (select date_trunc('month', j.visitante_em) = m.mes as v) x
  group by m.mes order by m.mes desc
$$;

-- ---------------------------------------------------------------------
-- Radar de multiplicação: gente na meta + alguém se formando pra liderar.
-- Candidato = líder em treinamento, ou quem concluiu a escola que forma
-- líder. "Ainda não" do supervisor tira a pessoa da conta.
-- ---------------------------------------------------------------------
create view celulas_radar with (security_invoker = true) as
select x.celula_id, x.igreja_id, x.estrutura_id, x.nome, x.membros, x.meta, x.candidatos, x.prontos, t.cor,
       case when x.membros >= x.meta and x.prontos > 0 then 'pronta' when x.membros >= x.meta then 'falta_lider'
            when x.prontos > 0 then 'falta_gente' else 'crescendo' end as situacao
from (
  select c.id as celula_id, c.igreja_id, c.estrutura_id, c.nome, m.n as membros, meta_da_celula(c.id) as meta,
         coalesce(k.lista, '[]') as candidatos, coalesce(k.prontos, 0) as prontos
  from celulas c
  cross join lateral (select count(*)::int as n from celula_participantes cp where cp.celula_id = c.id and cp.ate is null and cp.funcao <> 'frequentador') m
  cross join lateral (
    select jsonb_agg(jsonb_build_object('pessoa_id', y.pessoa_id, 'nome', y.nome, 'escola', y.escola, 'confirmado', y.confirmado) order by y.confirmado desc, y.escola nulls last, y.nome) as lista,
           (count(*) filter (where case (parametros_celulas(c.igreja_id)).multiplicar_escola
              when 'nao' then true when 'matriculado' then y.escola is not null else y.escola = 'concluiu' end))::int as prontos
    from (
      select cp.pessoa_id, p.nome, coalesce(f.confirmado, false) as confirmado,
             case when f.pessoa_id is not null or e.concluiu then 'concluiu' when e.cursando then 'cursando' end as escola
      from celula_participantes cp
      join pessoas p on p.id = cp.pessoa_id
      left join lateral (select fo.pessoa_id, bool_or(fo.situacao = 'confirmado') as confirmado from escola_formados fo join escolas es on es.id = fo.escola_id
                         where fo.pessoa_id = cp.pessoa_id and es.igreja_id = c.igreja_id and fo.situacao <> 'ainda_nao' group by fo.pessoa_id) f on true
      cross join lateral (
        select coalesce(bool_or(z.todos), false) as concluiu, coalesce(bool_or(z.algum), false) as cursando
        from (select bool_and(concluiu_modulo(cp.pessoa_id, n.id)) as todos,
                     bool_or(concluiu_modulo(cp.pessoa_id, n.id) or exists (
                       select 1 from escola_matriculas ma join escola_turmas tu on tu.id = ma.turma_id
                       where ma.pessoa_id = cp.pessoa_id and tu.nivel_id = n.id and ma.status = 'ativa')) as algum
              from escolas es join escola_niveis n on n.escola_id = es.id and n.ativo
              where es.igreja_id = c.igreja_id and es.forma_lider and es.ativa and cp.funcao = 'lider_treinamento' group by es.id) z) e
      where cp.celula_id = c.id and cp.ate is null and cp.funcao <> 'lider' and (cp.funcao = 'lider_treinamento' or f.pessoa_id is not null)
        and not exists (select 1 from escola_formados fo where fo.pessoa_id = cp.pessoa_id and fo.situacao = 'ainda_nao')
    ) y) k
  where c.status = 'ativa'
) x
left join celulas_termometro t on t.celula_id = x.celula_id;

-- ---------------------------------------------------------------------
-- Avisos
-- ---------------------------------------------------------------------
insert into regras_lembrete (igreja_id, codigo, offset_min, titulo, corpo) values
  (null, 'indicacao_nova',       0, 'Indicação: {pessoa}',            'A {celula} indicou pra {destino}. Veja e responda.'),
  (null, 'indicacao_aceita',     0, '{pessoa} entrou: {destino}',     'Sua indicação deu certo. Comemore com a célula!'),
  (null, 'indicacao_recusada',   0, 'Resposta da indicação',          'Agora não deu pra {pessoa} entrar em {destino}. Veja o motivo.'),
  (null, 'celula_pronta',        0, 'Pronta pra multiplicar?',        'A {celula} tem {membros} membros e {lider} em formação. Converse com o líder.'),
  (null, 'evento_sem_celula',  540, 'Gente nova do {evento}',         '{quantas} sem célula. Encaminhe enquanto o evento está fresco.')
on conflict do nothing;

create or replace function gerar_lembretes_ligacoes() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer := 0; r record; q uuid; rg regras_lembrete; v_vars jsonb; v_quando timestamptz; v_n integer;
begin
  -- célula pronta: a supervisão sabe uma vez por trimestre
  for r in
    select ra.*, supervisor_da_celula(ra.celula_id) as supervisor from celulas_radar ra where ra.situacao = 'pronta'
  loop
    rg := regra_efetiva(r.igreja_id, 'celula_pronta');
    continue when r.supervisor is null or not coalesce(rg.ativa, false);
    v_vars := jsonb_build_object('celula', r.nome, 'membros', r.membros, 'lider', r.candidatos->0->>'nome');
    perform notificar(r.supervisor, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars), '/painel/celulas/' || r.celula_id,
                      rg.codigo || ':' || r.celula_id || ':' || to_char(now(), 'YYYY-Q'));
    n := n + 1;
  end loop;

  -- dia seguinte ao evento: quem cuida de gente vê quem ficou sem célula
  for r in select * from eventos where status in ('publicado', 'encerrado') and tem_inscricao and fim between now() - interval '4 days' and now() loop
    rg := regra_efetiva(r.igreja_id, 'evento_sem_celula');
    continue when not coalesce(rg.ativa, false);
    v_quando := ((r.fim at time zone 'America/Sao_Paulo')::date + 1)::timestamp at time zone 'America/Sao_Paulo' + make_interval(mins => rg.offset_min);
    continue when v_quando > now() or v_quando < now() - interval '6 hours';
    select count(*) into v_n from fila_do_evento(r.id) f where f.compareceu and f.acompanhamento_id is null;
    continue when v_n = 0;
    v_vars := jsonb_build_object('evento', r.nome, 'quantas', v_n || case when v_n = 1 then ' pessoa' else ' pessoas' end);
    for q in select pessoas_com_permissao(r.igreja_id, 'pessoas.cuidar') loop
      perform notificar(q, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars), '/painel/eventos/' || r.id,
                        rg.codigo || ':' || r.id || ':' || q, v_quando);
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Segurança: leitura e escrita pelo servidor, que confere o alcance
-- ---------------------------------------------------------------------
alter table celula_funcoes enable row level security;
alter table indicacoes enable row level security;
create policy celula_funcoes_leitura on celula_funcoes for select using (
  exists (select 1 from celula_participantes cp where cp.id = participante_id
          and (cp.pessoa_id = minha_pessoa_id() or lidera_celula(cp.celula_id) or supervisiona_celula(cp.celula_id))));
create policy indicacoes_leitura on indicacoes for select using (
  indicado_por = minha_pessoa_id() or (celula_id is not null and supervisiona_celula(celula_id))
  or (ministerio_id is not null and lidera_ministerio(minha_pessoa_id(), ministerio_id))
  or (escola_id is not null and tem_permissao(igreja_id, '{escola.editar}')));

do $$
declare f text;
begin
  foreach f in array array[
    'vinculo_membro_desde()', 'ministerio_saiu_em()', 'celula_funcao_mudou()', 'meta_da_celula(uuid)', 'linha_do_tempo(uuid, uuid[])',
    'fila_do_evento(uuid)', 'sugerir_celulas(uuid, uuid, text, integer)', 'encaminhar_para_celula(uuid, uuid, uuid, uuid, text)',
    'pessoas_com_permissao(uuid, text)', 'indicar_pessoa(uuid, uuid, uuid, uuid, uuid, text)', 'cumprir_indicacao()', 'indicacao_respondida()',
    'responder_indicacao(uuid, uuid, boolean, text, uuid)', 'funil_da_igreja(uuid[], integer)', 'gerar_lembretes_ligacoes()']
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
revoke all on pessoa_jornada, celulas_radar from anon, authenticated;
grant all on celula_funcoes, indicacoes, pessoa_jornada, celulas_radar to service_role;
