-- =====================================================================
-- Escolas: Escola > Módulo > Turma. O conteúdo (aulas, materiais,
-- trabalhos, provas, produtos) mora no MÓDULO; a turma só guarda datas,
-- presença, entregas e resultado. Turma nova não copia nada.
-- Módulo = tabela escola_niveis (nome antigo mantido).
-- Conteúdo real, notas de corte e médias entram vazios: a igreja define.
-- Erros de regra saem como "ESCOLA: ..." e podem ir pra tela.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Catálogo
-- ---------------------------------------------------------------------
create table escolas (
  id           uuid primary key default gen_random_uuid(),
  igreja_id    uuid not null references igrejas(id),
  nome         text not null,
  descricao    text,
  ordem        smallint not null default 1,
  forma_lider  boolean not null default false,   -- quem conclui aparece como pronto pra liderar
  ativa        boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (igreja_id, nome),
  unique (id, igreja_id)
);

insert into escolas (igreja_id, nome, forma_lider)
select distinct igreja_id, 'Escola de Células', true from escola_niveis;

alter table escola_niveis
  add column escola_id        uuid,
  add column descricao        text,
  add column nota_min         numeric(4,1) check (nota_min between 0 and 10),   -- média pra aprovar; vazio = não exige
  add column aprovacao        text not null default 'automatica' check (aprovacao in ('automatica', 'manual')),
  add column trilha_etapa_id  uuid references trilha_etapas(id) on delete set null,
  alter column total_aulas drop not null;       -- vazio até a igreja definir
update escola_niveis n set escola_id = e.id from escolas e where e.igreja_id = n.igreja_id;
update escola_niveis n set trilha_etapa_id = (
  select te.id from trilha_etapas te where te.igreja_id = n.igreja_id and te.livro = n.livro order by te.ordem limit 1);
alter table escola_niveis
  alter column escola_id set not null,
  add constraint escola_niveis_escola_fk foreign key (escola_id, igreja_id) references escolas (id, igreja_id),
  drop constraint escola_niveis_igreja_id_ordem_key,
  add constraint escola_niveis_escola_ordem_key unique (escola_id, ordem);

-- ---------------------------------------------------------------------
-- Conteúdo do módulo
-- ---------------------------------------------------------------------
-- A aula N do módulo vale pra aula N de toda turma. escola_aulas.tema, quando preenchido, muda só naquela turma.
create table escola_conteudos (
  id        uuid primary key default gen_random_uuid(),
  nivel_id  uuid not null references escola_niveis(id) on delete cascade,
  numero    smallint not null check (numero > 0),
  titulo    text not null,
  resumo    text,
  unique (nivel_id, numero)
);

create table escola_materiais (
  id           uuid primary key default gen_random_uuid(),
  nivel_id     uuid not null references escola_niveis(id) on delete cascade,
  aula_numero  smallint check (aula_numero > 0),                       -- vazio = material do módulo todo
  turma_id     uuid references escola_turmas(id) on delete cascade,    -- preenchido = extra só daquela turma
  tipo         text not null check (tipo in ('link', 'pdf', 'video')),
  titulo       text not null,
  url          text not null check (url ~ '^https://'),
  ordem        smallint not null default 0,
  created_at   timestamptz not null default now()
);
create index escola_materiais_idx on escola_materiais (nivel_id, aula_numero, ordem);

-- Trabalho (texto e/ou arquivo) ou prova (questões)
create table escola_atividades (
  id             uuid primary key default gen_random_uuid(),
  nivel_id       uuid not null references escola_niveis(id) on delete cascade,
  serie_id       uuid not null default gen_random_uuid(),   -- versões da mesma atividade têm a mesma série
  tipo           text not null check (tipo in ('trabalho', 'prova')),
  titulo         text not null,
  instrucoes     text,
  peso           numeric(4,1) not null default 1 check (peso >= 0),
  nota_corte     numeric(4,1) check (nota_corte between 0 and 10),     -- vazio = sem corte
  obrigatoria    boolean not null default true,
  aceita_atraso  boolean not null default true,
  aula_numero    smallint check (aula_numero > 0),                     -- libera na aula N...
  prazo_dias     smallint check (prazo_dias between 0 and 365),        -- ...e vence tantos dias depois
  ativa          boolean not null default true,
  created_at     timestamptz not null default now()
);
create index escola_atividades_nivel_idx on escola_atividades (nivel_id, ativa);
create unique index escola_atividades_serie_uk on escola_atividades (serie_id) where ativa;

create table escola_questoes (
  id            uuid primary key default gen_random_uuid(),
  atividade_id  uuid not null references escola_atividades(id) on delete cascade,
  ordem         smallint not null default 0,
  tipo          text not null check (tipo in ('multipla', 'dissertativa', 'arquivo')),
  enunciado     text not null,
  opcoes        text[] not null default '{}',
  correta       smallint,                         -- posição em opcoes, a partir de 1. Nunca vai pro aluno.
  valor         numeric(5,1) not null default 1 check (valor > 0),
  check ((tipo = 'multipla' and cardinality(opcoes) between 2 and 8 and correta is not null and correta between 1 and cardinality(opcoes))
      or (tipo <> 'multipla' and cardinality(opcoes) = 0 and correta is null))
);
create index escola_questoes_idx on escola_questoes (atividade_id, ordem);

-- Produtos da Loja usados no módulo: só o vínculo, preço e estoque continuam na Loja
create table escola_nivel_produtos (
  nivel_id     uuid not null references escola_niveis(id) on delete cascade,
  produto_id   uuid not null references produtos(id) on delete cascade,
  obrigatorio  boolean not null default true,
  ordem        smallint not null default 0,
  primary key (nivel_id, produto_id)
);
-- Já tinha antes do app ou comprou no balcão sem se identificar
create table escola_material_proprio (
  pessoa_id    uuid not null references pessoas(id) on delete cascade,
  produto_id   uuid not null references produtos(id) on delete cascade,
  marcado_por  uuid references pessoas(id) on delete set null,
  marcado_em   timestamptz not null default now(),
  primary key (pessoa_id, produto_id)
);

-- ---------------------------------------------------------------------
-- Turma: datas, entregas, check-in e resultado
-- ---------------------------------------------------------------------
create table escola_turma_atividades (
  turma_id      uuid not null references escola_turmas(id) on delete cascade,
  atividade_id  uuid not null references escola_atividades(id),
  libera_em     timestamptz not null,
  prazo_em      timestamptz check (prazo_em > libera_em),
  primary key (turma_id, atividade_id)
);

create table escola_entregas (
  id             uuid primary key default gen_random_uuid(),
  turma_id       uuid not null,
  atividade_id   uuid not null,
  matricula_id   uuid not null references escola_matriculas(id) on delete cascade,
  status         text not null default 'enviada' check (status in ('enviada', 'devolvida', 'corrigida')),
  texto          text,
  arquivo_url    text check (arquivo_url ~ '^https://'),
  enviada_em     timestamptz not null default now(),
  atrasada       boolean not null default false,
  nota           numeric(4,1) check (nota between 0 and 10),
  comentario     text,
  corrigida_por  uuid references pessoas(id) on delete set null,       -- vazio = correção automática
  corrigida_em   timestamptz,
  unique (matricula_id, atividade_id),
  foreign key (turma_id, atividade_id) references escola_turma_atividades (turma_id, atividade_id),
  check ((status = 'corrigida') = (nota is not null))
);
create index escola_entregas_turma_idx on escola_entregas (turma_id, atividade_id, status);

create table escola_respostas (
  entrega_id   uuid not null references escola_entregas(id) on delete cascade,
  questao_id   uuid not null references escola_questoes(id),
  opcao        smallint,
  texto        text,
  arquivo_url  text check (arquivo_url ~ '^https://'),
  pontos       numeric(5,1) check (pontos >= 0),   -- vazio = esperando o professor
  primary key (entrega_id, questao_id)
);

-- Código que o professor mostra na aula. Fora de escola_aulas porque o calendário é aberto.
create table escola_checkins (
  aula_id     uuid primary key references escola_aulas(id) on delete cascade,
  codigo      text not null,
  ate         timestamptz not null,
  aberto_por  uuid references pessoas(id) on delete set null
);
alter table escola_presencas add column origem text not null default 'chamada' check (origem in ('chamada', 'aluno'));

alter table escola_matriculas
  add column nota_final        numeric(4,1),
  add column frequencia_final  numeric(5,1),
  add column decidida_em       timestamptz,
  add column decidida_por      uuid references pessoas(id) on delete set null,
  add column motivo            text;

-- Quem concluiu uma escola que forma líder. Ninguém vira líder sozinho: o supervisor ou pastor confirma.
create table escola_formados (
  escola_id       uuid not null references escolas(id) on delete cascade,
  pessoa_id       uuid not null references pessoas(id) on delete cascade,
  concluida_em    date not null default current_date,
  situacao        text not null default 'pronto' check (situacao in ('pronto', 'confirmado', 'ainda_nao')),
  observacao      text,
  confirmado_por  uuid references pessoas(id) on delete set null,
  confirmado_em   timestamptz,
  primary key (escola_id, pessoa_id)
);

-- ---------------------------------------------------------------------
-- Prova respondida não muda: pra alterar, cria uma versão nova
-- ---------------------------------------------------------------------
create or replace function travar_questoes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from escola_entregas
             where atividade_id in (case when tg_op <> 'INSERT' then old.atividade_id end, case when tg_op <> 'DELETE' then new.atividade_id end)) then
    raise exception 'ESCOLA: essa prova já foi respondida. Crie uma versão nova pra mudar as questões.';
  end if;
  return coalesce(new, old);
end $$;
create trigger escola_questoes_trava before insert or update or delete on escola_questoes
  for each row execute function travar_questoes();

create or replace function nova_versao_atividade(p_atividade uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare a escola_atividades%rowtype; v_nova uuid := gen_random_uuid();
begin
  select * into a from escola_atividades where id = p_atividade for update;
  if not found or not a.ativa then raise exception 'ESCOLA: essa atividade não está mais em uso'; end if;
  update escola_atividades set ativa = false where id = a.id;
  a.id := v_nova; a.created_at := now();
  insert into escola_atividades select a.*;
  insert into escola_questoes (atividade_id, ordem, tipo, enunciado, opcoes, correta, valor)
  select v_nova, ordem, tipo, enunciado, opcoes, correta, valor from escola_questoes where atividade_id = p_atividade;
  return v_nova;
end $$;

-- ---------------------------------------------------------------------
-- O que conta em cada turma: o que já foi marcado nela e, enquanto está
-- aberta, o que o módulo tem e ela ainda não marcou (marcada = false).
-- ---------------------------------------------------------------------
create view escola_atividades_turma with (security_invoker = true) as
select t.id as turma_id, a.id as atividade_id, a.nivel_id, a.serie_id, a.tipo, a.titulo, a.instrucoes, a.peso, a.nota_corte,
       a.obrigatoria, a.aceita_atraso, a.aula_numero, ta.libera_em, ta.prazo_em, ta.turma_id is not null as marcada
from escola_turmas t
join escola_atividades a on a.nivel_id = t.nivel_id
left join escola_turma_atividades ta on ta.turma_id = t.id and ta.atividade_id = a.id
where ta.turma_id is not null
   or (a.ativa and not t.encerrada and not exists (
         select 1 from escola_turma_atividades x join escola_atividades xa on xa.id = x.atividade_id
         where x.turma_id = t.id and xa.serie_id = a.serie_id));

-- ---------------------------------------------------------------------
-- Diário: uma linha por matrícula. `media` é a de agora (só o que foi
-- corrigido); `media_final` conta zero no obrigatório que falta.
-- `falta` lista o que impede a aprovação; vazio = aprovado se fechasse hoje.
-- ---------------------------------------------------------------------
-- 7.50 vira "7,5"
create or replace function numero_br(p numeric) returns text language sql immutable as $$ select replace(trim_scale(p)::text, '.', ',') $$;

create view escola_diario with (security_invoker = true) as
select b.*, round(100.0 * (b.aulas_dadas + b.entregues) / nullif(b.aulas + b.obrigatorias, 0))::int as progresso_pct,
       array_remove(array[
         case when b.frequencia_final_pct < b.frequencia_min then 'presença de ' || numero_br(b.frequencia_final_pct) || '%, precisa de ' || b.frequencia_min || '%' end,
         case when b.obrigatorias > b.entregues then (b.obrigatorias - b.entregues) || case when b.obrigatorias - b.entregues = 1 then ' entrega pendente' else ' entregas pendentes' end end,
         case when b.a_corrigir > 0 then b.a_corrigir || case when b.a_corrigir = 1 then ' correção pendente' else ' correções pendentes' end end,
         case when b.abaixo_do_corte <> '' then 'abaixo da nota de corte em ' || b.abaixo_do_corte end,
         case when coalesce(b.media_final, 0) < b.nota_min then 'média ' || numero_br(coalesce(b.media_final, 0)) || ', precisa de ' || numero_br(b.nota_min) end
       ], null) as falta
from (
  select m.id as matricula_id, m.turma_id, m.pessoa_id, m.status, t.nivel_id, t.encerrada, n.frequencia_min, n.nota_min,
         au.aulas, least(au.dadas, au.aulas) as aulas_dadas, pr.presencas, pr.faltas,
         round(100.0 * pr.presencas / nullif(pr.presencas + pr.faltas, 0), 1) as frequencia_pct,
         coalesce(round(100.0 * pr.presencas / nullif(au.aulas, 0), 1), 0) as frequencia_final_pct,
         at.obrigatorias, at.entregues, at.a_corrigir, at.atrasadas, at.abaixo_do_corte, at.media, at.media_final
  from escola_matriculas m
  join escola_turmas t on t.id = m.turma_id
  join escola_niveis n on n.id = t.nivel_id
  cross join lateral (
    select coalesce(nullif(count(*), 0), n.total_aulas, 0)::int as aulas, (count(*) filter (where a.inicio <= now()))::int as dadas
    from escola_aulas a where a.turma_id = t.id) au
  cross join lateral (
    select (count(*) filter (where p.presente))::int as presencas, (count(*) filter (where not p.presente))::int as faltas
    from escola_presencas p where p.matricula_id = m.id) pr
  cross join lateral (
    select (count(*) filter (where x.obrigatoria))::int as obrigatorias,
           (count(*) filter (where x.obrigatoria and e.status in ('enviada', 'corrigida')))::int as entregues,
           (count(*) filter (where e.status = 'enviada'))::int as a_corrigir,
           (count(*) filter (where x.obrigatoria and x.prazo_em < now() and coalesce(e.status, 'devolvida') = 'devolvida'))::int as atrasadas,
           coalesce(string_agg(x.titulo, ', ' order by x.titulo) filter (where x.obrigatoria and e.nota < x.nota_corte), '') as abaixo_do_corte,
           round(sum(e.nota * x.peso) filter (where e.nota is not null) / nullif(sum(x.peso) filter (where e.nota is not null), 0), 1) as media,
           round(sum(coalesce(e.nota, 0) * x.peso) filter (where x.obrigatoria or e.nota is not null)
                 / nullif(sum(x.peso) filter (where x.obrigatoria or e.nota is not null), 0), 1) as media_final
    from escola_atividades_turma x
    left join escola_entregas e on e.atividade_id = x.atividade_id and e.matricula_id = m.id
    where x.turma_id = t.id) at
) b;

-- ---------------------------------------------------------------------
-- Turma nova e cronograma
-- ---------------------------------------------------------------------
-- Por que a atividade ainda não pode ir pro aluno (null = pode)
create or replace function atividade_incompleta(p_atividade uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when a.tipo = 'prova' and not exists (select 1 from escola_questoes q where q.atividade_id = a.id)
              then 'a prova ainda não tem questões' end
  from escola_atividades a where a.id = p_atividade
$$;

-- Marca na turma o que o módulo já diz em qual aula sai. Não mexe no que já foi marcado nem no que já passou.
create or replace function marcar_atividades(p_turma uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into escola_turma_atividades (turma_id, atividade_id, libera_em, prazo_em)
  select p_turma, x.atividade_id, au.inicio, au.inicio + make_interval(days => nullif(a.prazo_dias, 0)::int)
  from escola_atividades_turma x
  join escola_atividades a on a.id = x.atividade_id
  join escola_aulas au on au.turma_id = p_turma and au.numero = x.aula_numero
  where x.turma_id = p_turma and not x.marcada and au.inicio > now() and atividade_incompleta(x.atividade_id) is null
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function gerar_aulas(p_turma uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare t escola_turmas%rowtype; v_total smallint; n integer;
begin
  select * into t from escola_turmas where id = p_turma;
  if t.dia_semana is null or t.horario is null then raise exception 'ESCOLA: a turma está sem dia ou horário'; end if;
  select total_aulas into v_total from escola_niveis where id = t.nivel_id;
  if v_total is null then raise exception 'ESCOLA: defina quantas aulas o módulo tem'; end if;
  insert into escola_aulas (turma_id, numero, inicio)
  select p_turma, i, (t.inicio + (t.dia_semana - extract(dow from t.inicio)::int + 7) % 7 + (i - 1) * 7 + t.horario) at time zone t.fuso
  from generate_series(1, v_total) i
  on conflict (turma_id, numero) do nothing;
  get diagnostics n = row_count;
  perform marcar_atividades(p_turma);
  return n;
end $$;

create or replace function abrir_turma(
  p_nivel uuid, p_nome text, p_inicio date, p_dia smallint, p_horario time, p_local text default null,
  p_online boolean default false, p_vagas integer default null, p_professor uuid default null, p_coordenador uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_igreja uuid;
begin
  select igreja_id into v_igreja from escola_niveis where id = p_nivel and ativo;
  if not found then raise exception 'ESCOLA: esse módulo não está aberto pra turmas'; end if;
  insert into escola_turmas (nivel_id, igreja_id, nome, inicio, dia_semana, horario, local, online, vagas, professor_id, coordenador_id)
  values (p_nivel, v_igreja, p_nome, p_inicio, p_dia, p_horario, p_local, p_online, p_vagas, p_professor, p_coordenador)
  returning id into v_id;
  perform gerar_aulas(v_id);
  return v_id;
end $$;

create or replace function marcar_atividade(p_turma uuid, p_atividade uuid, p_libera timestamptz, p_prazo timestamptz default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_falta text;
begin
  if not exists (select 1 from escola_atividades_turma where turma_id = p_turma and atividade_id = p_atividade) then
    raise exception 'ESCOLA: essa atividade não é desta turma';
  end if;
  if exists (select 1 from escola_turmas where id = p_turma and encerrada) then raise exception 'ESCOLA: a turma já foi encerrada'; end if;
  v_falta := atividade_incompleta(p_atividade);
  if v_falta is not null then raise exception 'ESCOLA: %', v_falta; end if;
  if p_prazo <= p_libera then raise exception 'ESCOLA: o prazo precisa ser depois da liberação'; end if;
  insert into escola_turma_atividades (turma_id, atividade_id, libera_em, prazo_em) values (p_turma, p_atividade, p_libera, p_prazo)
  on conflict (turma_id, atividade_id) do update set libera_em = excluded.libera_em, prazo_em = excluded.prazo_em;
end $$;

-- Remarca uma aula (e as seguintes, se pedir). O que ainda não foi liberado anda junto com a aula dele.
create or replace function remarcar_aula(p_aula uuid, p_inicio timestamptz, p_seguintes boolean default false) returns integer
language plpgsql security definer set search_path = public as $$
declare a escola_aulas%rowtype; t escola_turmas%rowtype; v_dif interval; n integer; rg regras_lembrete; v_vars jsonb; r record;
begin
  select * into a from escola_aulas where id = p_aula for update;
  if not found then raise exception 'ESCOLA: aula não encontrada'; end if;
  if exists (select 1 from escola_presencas where aula_id = p_aula) then raise exception 'ESCOLA: essa aula já teve chamada'; end if;
  select * into t from escola_turmas where id = a.turma_id;
  if t.encerrada then raise exception 'ESCOLA: a turma já foi encerrada'; end if;
  v_dif := p_inicio - a.inicio;
  if v_dif = interval '0' then return 0; end if;
  update escola_aulas set inicio = inicio + v_dif
   where turma_id = a.turma_id and (id = p_aula or (p_seguintes and numero > a.numero));
  get diagnostics n = row_count;
  update escola_turma_atividades ta set libera_em = ta.libera_em + v_dif, prazo_em = ta.prazo_em + v_dif
    from escola_atividades x
   where x.id = ta.atividade_id and ta.turma_id = a.turma_id and ta.libera_em > now()
     and (x.aula_numero = a.numero or (p_seguintes and x.aula_numero > a.numero));

  rg := regra_efetiva(t.igreja_id, 'escola_aula_mudou');
  if coalesce(rg.ativa, false) and p_inicio > now() then
    v_vars := jsonb_build_object('turma', t.nome, 'numero', a.numero,
      'data', to_char(p_inicio at time zone t.fuso, 'DD/MM'), 'hora', to_char(p_inicio at time zone t.fuso, 'HH24:MI'));
    for r in select pessoa_id from escola_matriculas where turma_id = t.id and status = 'ativa' loop
      perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars), '/app/escola',
                        rg.codigo || ':' || p_aula || ':' || extract(epoch from p_inicio) || ':' || r.pessoa_id);
    end loop;
  end if;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Matrícula: respeita o módulo anterior e as vagas
-- ---------------------------------------------------------------------
create or replace function concluiu_modulo(p_pessoa uuid, p_nivel uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from escola_matriculas m join escola_turmas t on t.id = m.turma_id
                 where m.pessoa_id = p_pessoa and t.nivel_id = p_nivel and m.status = 'aprovada')
      or exists (select 1 from escola_niveis n join pessoa_trilha pt on pt.etapa_id = n.trilha_etapa_id
                 where n.id = p_nivel and pt.pessoa_id = p_pessoa and pt.concluida_em is not null)
$$;

-- p_forcar: a gestão da escola aceita sem o módulo anterior (fez antes do app, veio de outra igreja)
create or replace function matricular_aluno(p_turma uuid, p_pessoa uuid, p_forcar boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare t escola_turmas%rowtype; v_pre record; m escola_matriculas%rowtype;
begin
  select * into t from escola_turmas where id = p_turma for update;   -- segura a contagem de vagas
  if not found or t.encerrada then raise exception 'ESCOLA: essa turma não está aberta'; end if;
  select * into m from escola_matriculas where turma_id = p_turma and pessoa_id = p_pessoa;
  if m.status in ('ativa', 'aprovada', 'reprovada') then raise exception 'ESCOLA: já está nessa turma'; end if;
  if exists (select 1 from escola_matriculas x join escola_turmas xt on xt.id = x.turma_id
             where x.pessoa_id = p_pessoa and x.status = 'ativa' and xt.nivel_id = t.nivel_id and not xt.encerrada) then
    raise exception 'ESCOLA: já está em outra turma deste módulo';
  end if;
  select pre.id, pre.nome into v_pre from escola_niveis n join escola_niveis pre on pre.id = n.pre_requisito_id where n.id = t.nivel_id;
  if v_pre.id is not null and not p_forcar and not concluiu_modulo(p_pessoa, v_pre.id) then
    raise exception 'ESCOLA: precisa concluir "%" antes', v_pre.nome;
  end if;
  if t.vagas is not null and (select count(*) from escola_matriculas where turma_id = p_turma and status in ('ativa', 'pendente') and pessoa_id <> p_pessoa) >= t.vagas then
    raise exception 'ESCOLA: a turma está lotada';
  end if;
  insert into escola_matriculas (turma_id, pessoa_id) values (p_turma, p_pessoa)
  on conflict (turma_id, pessoa_id) do update set status = 'ativa', decidida_em = null, decidida_por = null, motivo = null,
    nota_final = null, frequencia_final = null
  returning * into m;
  return m.id;
end $$;

-- ---------------------------------------------------------------------
-- Presença
-- ---------------------------------------------------------------------
create or replace function abrir_checkin(p_aula uuid, p_autor uuid, p_minutos integer default 30) returns text
language plpgsql security definer set search_path = public as $$
declare a record; v_codigo text;
begin
  select au.inicio, t.encerrada into a from escola_aulas au join escola_turmas t on t.id = au.turma_id where au.id = p_aula;
  if not found or a.encerrada then raise exception 'ESCOLA: essa turma não está aberta'; end if;
  if now() not between a.inicio - interval '2 hours' and a.inicio + interval '12 hours' then
    raise exception 'ESCOLA: o check-in só abre no dia da aula';
  end if;
  -- sem letras que se confundem (I, L, O) nem números
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ', 1 + get_byte(b, i) % 23, 1), '') into v_codigo
    from (select uuid_send(gen_random_uuid()) as b) x, generate_series(0, 4) i;
  insert into escola_checkins (aula_id, codigo, ate, aberto_por)
  values (p_aula, v_codigo, now() + make_interval(mins => p_minutos), p_autor)
  on conflict (aula_id) do update set codigo = excluded.codigo, ate = excluded.ate, aberto_por = excluded.aberto_por;
  return v_codigo;
end $$;

create or replace function fazer_checkin(p_aula uuid, p_pessoa uuid, p_codigo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_matricula uuid;
begin
  select m.id into v_matricula from escola_aulas a join escola_matriculas m on m.turma_id = a.turma_id
   where a.id = p_aula and m.pessoa_id = p_pessoa and m.status = 'ativa';
  if not found then raise exception 'ESCOLA: você não está nessa turma'; end if;
  if not exists (select 1 from escola_checkins where aula_id = p_aula and ate > now() and codigo = upper(btrim(p_codigo))) then
    raise exception 'ESCOLA: código errado ou vencido. Confira com o professor.';
  end if;
  insert into escola_presencas (aula_id, matricula_id, presente, origem) values (p_aula, v_matricula, true, 'aluno')
  on conflict (aula_id, matricula_id) do update set presente = true, origem = 'aluno', registrado_em = now()
    where not escola_presencas.presente;
end $$;

-- Grava só quem o professor marcou. Quem fez check-in depois que a tela abriu não vira falta.
create or replace function salvar_chamada(p_aula uuid, p_presentes uuid[], p_ausentes uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from escola_aulas a join escola_turmas t on t.id = a.turma_id where a.id = p_aula and (t.encerrada or a.inicio > now() + interval '3 hours')) then
    raise exception 'ESCOLA: essa aula não está aberta pra chamada';
  end if;
  insert into escola_presencas (aula_id, matricula_id, presente)
  select p_aula, m.id, m.id = any (p_presentes)
  from escola_aulas a join escola_matriculas m on m.turma_id = a.turma_id and m.status = 'ativa'
  where a.id = p_aula and m.id = any (p_presentes || p_ausentes)
  on conflict (aula_id, matricula_id) do update set presente = excluded.presente, origem = 'chamada', registrado_em = now()
    where escola_presencas.presente <> excluded.presente;
end $$;

-- ---------------------------------------------------------------------
-- Entregas e correção
-- ---------------------------------------------------------------------
-- Fecha a nota da prova quando todas as questões têm pontos
create or replace function fechar_nota_prova(p_entrega uuid, p_autor uuid) returns numeric
language plpgsql security definer set search_path = public as $$
declare v_nota numeric;
begin
  select round(10 * sum(r.pontos) / sum(q.valor), 1) into v_nota
  from escola_respostas r join escola_questoes q on q.id = r.questao_id
  where r.entrega_id = p_entrega having count(*) = count(r.pontos);
  if v_nota is not null then
    update escola_entregas set status = 'corrigida', nota = v_nota, corrigida_por = p_autor, corrigida_em = now() where id = p_entrega;
  end if;
  return v_nota;
end $$;

-- p_respostas = [{ "questao_id": uuid, "opcao": int, "texto": text, "arquivo_url": text }]
create or replace function enviar_atividade(
  p_matricula uuid, p_atividade uuid, p_texto text default null, p_arquivo text default null, p_respostas jsonb default '[]'
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_turma uuid; a record; v_id uuid; v_refazendo boolean;
begin
  select m.turma_id into v_turma from escola_matriculas m join escola_turmas t on t.id = m.turma_id
   where m.id = p_matricula and m.status = 'ativa' and not t.encerrada;
  if not found then raise exception 'ESCOLA: sua matrícula não está ativa nessa turma'; end if;
  select x.tipo, x.aceita_atraso, ta.libera_em, ta.prazo_em into a
    from escola_turma_atividades ta join escola_atividades x on x.id = ta.atividade_id
   where ta.turma_id = v_turma and ta.atividade_id = p_atividade;
  if not found or a.libera_em > now() then raise exception 'ESCOLA: essa atividade ainda não foi liberada'; end if;
  v_refazendo := exists (select 1 from escola_entregas where matricula_id = p_matricula and atividade_id = p_atividade and status = 'devolvida');
  if a.prazo_em < now() and not a.aceita_atraso and not v_refazendo then raise exception 'ESCOLA: o prazo acabou'; end if;
  if a.tipo = 'trabalho' and nullif(btrim(p_texto), '') is null and p_arquivo is null then
    raise exception 'ESCOLA: escreva a resposta ou mande o arquivo';
  end if;

  insert into escola_entregas (turma_id, atividade_id, matricula_id, texto, arquivo_url, atrasada)
  values (v_turma, p_atividade, p_matricula, nullif(btrim(p_texto), ''), p_arquivo, coalesce(a.prazo_em < now(), false))
  on conflict (matricula_id, atividade_id) do update
    set texto = excluded.texto, arquivo_url = excluded.arquivo_url, enviada_em = now(), status = 'enviada',
        atrasada = excluded.atrasada and escola_entregas.status <> 'devolvida' or escola_entregas.atrasada
    where escola_entregas.status = 'devolvida' or (a.tipo = 'trabalho' and escola_entregas.status = 'enviada')
  returning id into v_id;
  if v_id is null then raise exception 'ESCOLA: você já entregou essa atividade'; end if;

  if a.tipo = 'prova' then
    delete from escola_respostas where entrega_id = v_id;
    insert into escola_respostas (entrega_id, questao_id, opcao, texto, arquivo_url, pontos)
    select v_id, q.id, r.opcao, r.texto, r.arquivo_url,
           case when q.tipo = 'multipla' then case when r.opcao = q.correta then q.valor else 0 end
                when r.texto is null and r.arquivo_url is null then 0 end          -- em branco vale zero
    from escola_questoes q
    left join lateral (
      select case when q.tipo = 'multipla' then (j->>'opcao')::smallint end as opcao,
             case when q.tipo <> 'multipla' then nullif(btrim(j->>'texto'), '') end as texto,
             case when q.tipo = 'arquivo' then nullif(j->>'arquivo_url', '') end as arquivo_url
      from jsonb_array_elements(p_respostas) j where (j->>'questao_id')::uuid = q.id limit 1) r on true
    where q.atividade_id = p_atividade;
    perform fechar_nota_prova(v_id, null);
  end if;
  return v_id;
end $$;

-- Trabalho: p_nota. Prova: p_pontos = { "questao_id": pontos }, a nota sai da soma.
-- p_devolver: volta pro aluno refazer, mesmo depois do prazo.
create or replace function corrigir_entrega(
  p_entrega uuid, p_autor uuid, p_nota numeric default null, p_comentario text default null, p_pontos jsonb default '{}', p_devolver boolean default false
) returns numeric language plpgsql security definer set search_path = public as $$
declare e record; v_nota numeric := p_nota; rg regras_lembrete; v_vars jsonb;
begin
  select en.id, m.pessoa_id, m.status as matricula, t.igreja_id, x.tipo, x.titulo into e
  from escola_entregas en
  join escola_matriculas m on m.id = en.matricula_id
  join escola_turmas t on t.id = en.turma_id
  join escola_atividades x on x.id = en.atividade_id
  where en.id = p_entrega for update of en;
  if not found then raise exception 'ESCOLA: entrega não encontrada'; end if;
  if e.matricula <> 'ativa' then raise exception 'ESCOLA: o resultado desse aluno já saiu'; end if;

  if p_devolver then
    update escola_entregas set status = 'devolvida', nota = null, comentario = p_comentario, corrigida_por = p_autor, corrigida_em = now() where id = p_entrega;
    v_nota := null;
  elsif e.tipo = 'prova' then
    if exists (select 1 from jsonb_each_text(p_pontos) k join escola_questoes q on q.id = k.key::uuid where k.value::numeric not between 0 and q.valor) then
      raise exception 'ESCOLA: os pontos passam do valor da questão';
    end if;
    update escola_respostas r set pontos = k.value::numeric from jsonb_each_text(p_pontos) k
     where r.entrega_id = p_entrega and r.questao_id = k.key::uuid;
    update escola_entregas set comentario = p_comentario where id = p_entrega;
    v_nota := fechar_nota_prova(p_entrega, p_autor);
    if v_nota is null then raise exception 'ESCOLA: falta dar pontos em alguma questão'; end if;
  else
    if v_nota is null or v_nota not between 0 and 10 then raise exception 'ESCOLA: a nota vai de 0 a 10'; end if;
    update escola_entregas set status = 'corrigida', nota = v_nota, comentario = p_comentario, corrigida_por = p_autor, corrigida_em = now() where id = p_entrega;
  end if;

  rg := regra_efetiva(e.igreja_id, case when p_devolver then 'escola_devolvida' else 'escola_nota' end);
  if coalesce(rg.ativa, false) then
    v_vars := jsonb_build_object('atividade', e.titulo, 'nota', numero_br(v_nota));
    perform notificar(e.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars), '/app/escola',
                      rg.codigo || ':' || p_entrega || ':' || extract(epoch from now()));
  end if;
  return v_nota;
end $$;

-- ---------------------------------------------------------------------
-- Resultado: aprova, libera o próximo módulo e avisa quem está pronto
-- ---------------------------------------------------------------------
create or replace function decidir_matricula(p_matricula uuid, p_status status_matricula, p_autor uuid default null, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare m record; d record; v_etapa uuid; v_proximo text; v_celula uuid; v_super uuid; rg regras_lembrete; v_vars jsonb;
begin
  select ma.id, ma.pessoa_id, ma.status, ma.decidida_em, t.fuso, n.id as nivel_id, n.nome as nivel, n.igreja_id, n.livro, n.trilha_etapa_id,
         e.id as escola_id, e.nome as escola, e.forma_lider, p.nome as pessoa
    into m
    from escola_matriculas ma join escola_turmas t on t.id = ma.turma_id join escola_niveis n on n.id = t.nivel_id
    join escolas e on e.id = n.escola_id join pessoas p on p.id = ma.pessoa_id
   where ma.id = p_matricula for update of ma;
  if not found then raise exception 'ESCOLA: matrícula não encontrada'; end if;
  if m.status = p_status then return; end if;
  select frequencia_final_pct, media_final into d from escola_diario where matricula_id = p_matricula;
  update escola_matriculas set status = p_status, motivo = p_motivo, decidida_por = p_autor,
         decidida_em = case when p_status in ('aprovada', 'reprovada', 'desistente') then now() end,
         frequencia_final = case when p_status in ('aprovada', 'reprovada') then d.frequencia_final_pct end,
         nota_final = case when p_status in ('aprovada', 'reprovada') then d.media_final end
   where id = p_matricula;

  v_etapa := coalesce(m.trilha_etapa_id, (select id from trilha_etapas where igreja_id = m.igreja_id and livro = m.livro order by ordem limit 1));
  if p_status = 'aprovada' then
    if v_etapa is not null then
      insert into pessoa_trilha (pessoa_id, etapa_id, concluida_em) values (m.pessoa_id, v_etapa, (now() at time zone m.fuso)::date)
      on conflict (pessoa_id, etapa_id) do update set concluida_em = coalesce(pessoa_trilha.concluida_em, excluded.concluida_em);
    end if;
  elsif m.status = 'aprovada' then
    -- voltou atrás: desfaz só o que esta aprovação tinha marcado
    update pessoa_trilha set concluida_em = null
     where pessoa_id = m.pessoa_id and etapa_id = v_etapa and concluida_em = (m.decidida_em at time zone m.fuso)::date;
    delete from escola_formados where escola_id = m.escola_id and pessoa_id = m.pessoa_id and situacao = 'pronto';
  end if;

  if p_status in ('aprovada', 'reprovada') then
    select n.nome into v_proximo from escola_niveis n where n.pre_requisito_id = m.nivel_id and n.ativo order by n.ordem limit 1;
    rg := regra_efetiva(m.igreja_id, case when p_status = 'aprovada' then 'escola_aprovado' else 'escola_reprovado' end);
    if coalesce(rg.ativa, false) then
      v_vars := jsonb_build_object('modulo', m.nivel, 'proximo', coalesce('Próximo passo: ' || v_proximo || '.', ''));
      perform notificar(m.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), btrim(preencher(rg.corpo, v_vars)), '/app/escola',
                        rg.codigo || ':' || p_matricula || ':' || extract(epoch from now()));
    end if;
  end if;

  -- terminou todos os módulos de uma escola que forma líder
  if p_status = 'aprovada' and m.forma_lider
     and not exists (select 1 from escola_niveis n where n.escola_id = m.escola_id and n.ativo and not concluiu_modulo(m.pessoa_id, n.id)) then
    insert into escola_formados (escola_id, pessoa_id) values (m.escola_id, m.pessoa_id) on conflict do nothing;
    if found then
      select celula_id into v_celula from celula_participantes where pessoa_id = m.pessoa_id and ate is null limit 1;
      v_super := supervisor_da_celula(v_celula);
      rg := regra_efetiva(m.igreja_id, 'escola_pronto');
      if v_super is not null and v_super <> m.pessoa_id and coalesce(rg.ativa, false) then
        v_vars := jsonb_build_object('pessoa', m.pessoa, 'escola', m.escola, 'celula', (select nome from celulas where id = v_celula));
        perform notificar(v_super, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars), '/painel/celulas/' || v_celula,
                          rg.codigo || ':' || m.escola_id || ':' || m.pessoa_id || ':' || extract(epoch from now()));
      end if;
    end if;
  end if;
end $$;

-- O que falta resolver antes de fechar a turma (vazio = pode)
create or replace function pendencias_turma(p_turma uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select array_remove(array[
    case when a.n = 0 then 'a turma não tem aulas' end,
    case when a.futuras > 0 then a.futuras || ' aula(s) ainda vão acontecer' end,
    case when a.sem_chamada > 0 then a.sem_chamada || ' aula(s) sem chamada' end,
    case when c.n > 0 then c.n || ' entrega(s) sem correção' end,
    case when x.soltas is not null then 'atividade obrigatória sem data: ' || x.soltas end,
    case when n.nota_min is not null and x.total = 0 then 'o módulo pede média, mas não tem trabalho nem prova' end], null)
  from escola_turmas t join escola_niveis n on n.id = t.nivel_id
  cross join lateral (
    select count(*) as n, count(*) filter (where au.inicio > now()) as futuras,
           count(*) filter (where au.inicio <= now() and not exists (select 1 from escola_presencas p where p.aula_id = au.id)) as sem_chamada
    from escola_aulas au where au.turma_id = t.id) a
  cross join lateral (
    select count(*) as n from escola_entregas e join escola_matriculas m on m.id = e.matricula_id
    where e.turma_id = t.id and e.status = 'enviada' and m.status = 'ativa') c
  cross join lateral (
    select count(*) as total, string_agg(v.titulo, ', ' order by v.titulo) filter (where v.obrigatoria and not v.marcada) as soltas
    from escola_atividades_turma v where v.turma_id = t.id) x
  where t.id = p_turma
$$;

-- Automática: aprova quem cumpriu tudo. Manual: fecha e deixa cada aluno esperando a decisão.
drop function encerrar_turma(uuid);
create function encerrar_turma(p_turma uuid, p_autor uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare t record; v_falta text[]; r record;
begin
  select tu.encerrada, n.aprovacao into t from escola_turmas tu join escola_niveis n on n.id = tu.nivel_id where tu.id = p_turma for update of tu;
  if not found or t.encerrada then raise exception 'ESCOLA: essa turma não está aberta'; end if;
  v_falta := pendencias_turma(p_turma);
  if cardinality(v_falta) > 0 then raise exception 'ESCOLA: antes de encerrar: %', array_to_string(v_falta, '; '); end if;
  if t.aprovacao = 'automatica' then
    for r in select matricula_id, falta from escola_diario where turma_id = p_turma and status = 'ativa' loop
      perform decidir_matricula(r.matricula_id, case when cardinality(r.falta) = 0 then 'aprovada'::status_matricula else 'reprovada' end,
                                p_autor, nullif(array_to_string(r.falta, '; '), ''));
    end loop;
  end if;
  update escola_turmas set encerrada = true where id = p_turma;
end $$;

-- ---------------------------------------------------------------------
-- Loja: o que o aluno precisa do módulo e se já tem
-- ---------------------------------------------------------------------
create or replace function materiais_da_loja(p_pessoa uuid, p_nivel uuid)
returns table (produto_id uuid, nome text, foto_url text, obrigatorio boolean, a_partir_de integer, situacao text, codigo_retirada text)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.foto_url, np.obrigatorio, va.preco,
         case when tem.produto_id is not null or c.entregue then 'tem'
              when c.status = 'pago' then 'retirar'
              when c.status = 'pendente' then 'pagar'
              when p.ativo and va.disponivel then 'disponivel'
              else 'esgotado' end,
         case when tem.produto_id is null and not c.entregue then c.codigo_retirada end
  from escola_nivel_produtos np
  join produtos p on p.id = np.produto_id
  left join escola_material_proprio tem on tem.produto_id = p.id and tem.pessoa_id = p_pessoa
  cross join lateral (
    select min(v.valor_centavos) as preco,
           coalesce(bool_or(v.estoque > 0), false) as disponivel
    from variacoes v where v.produto_id = p.id and v.ativo) va
  left join lateral (
    select pe.status, pe.codigo_retirada, ip.entregue_em is not null as entregue
    from itens_pedido ip join pedidos pe on pe.id = ip.pedido_id join variacoes v on v.id = ip.variacao_id
    where v.produto_id = p.id and pe.comprador_id = p_pessoa and pe.status in ('pago', 'pendente')
      and (pe.status = 'pago' or pe.expira_em is null or pe.expira_em > now())
    order by (ip.entregue_em is not null and pe.status = 'pago') desc, pe.status = 'pago' desc, pe.created_at desc limit 1) c on true
  where np.nivel_id = p_nivel and (p.ativo or c.status is not null or tem.produto_id is not null)
  order by np.ordem, p.nome
$$;

-- ---------------------------------------------------------------------
-- Avisos
-- ---------------------------------------------------------------------
insert into regras_lembrete (igreja_id, codigo, offset_min, titulo, corpo) values
  (null, 'escola_liberada',        0, '{atividade} no ar',            'Já dá pra fazer. {prazo}'),
  (null, 'escola_prazo',       -1440, 'Falta entregar',               '{atividade} vence {data} às {hora}.'),
  (null, 'escola_correcao',     4320, 'Entregas pra corrigir',        '{quantas} em {turma} esperando nota.'),
  (null, 'escola_nota',            0, 'Saiu sua nota',                '{atividade}: {nota}.'),
  (null, 'escola_devolvida',       0, 'Ajuste seu trabalho',          '{atividade} voltou com um comentário do professor.'),
  (null, 'escola_aula_mudou',      0, 'Aula remarcada',               'A aula {numero} de {turma} ficou pra {data} às {hora}.'),
  (null, 'escola_aprovado',        0, 'Você concluiu {modulo}',       'Parabéns! {proximo}'),
  (null, 'escola_reprovado',       0, 'Resultado de {modulo}',        'Dessa vez não deu. Fala com seu professor sobre o próximo passo.'),
  (null, 'escola_pronto',          0, '{pessoa} concluiu a {escola}', 'A célula {celula} tem alguém pronto pra liderar. Confirme quando for a hora.')
on conflict do nothing;

create or replace function gerar_lembretes_atividades() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer := 0; r record; rg regras_lembrete; v_vars jsonb; v_quando timestamptz;
begin
  -- liberou e está perto do prazo: só pra quem ainda não entregou
  for r in
    select ta.turma_id, ta.atividade_id, ta.libera_em, ta.prazo_em, x.titulo, t.igreja_id, t.fuso, m.pessoa_id
    from escola_turma_atividades ta
    join escola_atividades x on x.id = ta.atividade_id
    join escola_turmas t on t.id = ta.turma_id and not t.encerrada
    join escola_matriculas m on m.turma_id = t.id and m.status = 'ativa'
    left join escola_entregas e on e.matricula_id = m.id and e.atividade_id = x.id
    where coalesce(e.status, 'devolvida') = 'devolvida' and ta.libera_em <= now()
      and (ta.libera_em > now() - interval '7 days' or ta.prazo_em between now() and now() + interval '7 days')
  loop
    v_vars := jsonb_build_object('atividade', r.titulo,
      'data', to_char(r.prazo_em at time zone r.fuso, 'DD/MM'), 'hora', to_char(r.prazo_em at time zone r.fuso, 'HH24:MI'),
      'prazo', coalesce('Entrega até ' || to_char(r.prazo_em at time zone r.fuso, 'DD/MM "às" HH24:MI') || '.', 'Sem prazo definido.'));
    for rg in select (regra_efetiva(r.igreja_id, c)).* from unnest(array['escola_liberada', 'escola_prazo']) c loop
      continue when rg.id is null or not rg.ativa;
      v_quando := case rg.codigo when 'escola_liberada' then r.libera_em else r.prazo_em end + make_interval(mins => rg.offset_min);
      continue when v_quando is null or v_quando > now() or v_quando < now() - interval '6 hours' or (rg.codigo = 'escola_prazo' and r.prazo_em <= now());
      perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars), '/app/escola',
        rg.codigo || ':' || r.turma_id || ':' || r.atividade_id || ':' || r.pessoa_id
          || case when rg.codigo = 'escola_prazo' then ':' || extract(epoch from r.prazo_em) else '' end, v_quando);
      n := n + 1;
    end loop;
  end loop;

  -- entrega parada: um aviso por semana pra quem ensina a turma
  for r in
    select t.id, t.nome, t.igreja_id, count(*) as quantas, min(e.enviada_em) as desde, prof.pessoa_id
    from escola_entregas e
    join escola_turmas t on t.id = e.turma_id and not t.encerrada
    join escola_matriculas m on m.id = e.matricula_id and m.status = 'ativa'
    cross join lateral (
      select t.professor_id as pessoa_id where t.professor_id is not null
      union select tp.pessoa_id from escola_turma_professores tp where tp.turma_id = t.id) prof
    where e.status = 'enviada'
    group by t.id, prof.pessoa_id
  loop
    rg := regra_efetiva(r.igreja_id, 'escola_correcao');
    continue when not coalesce(rg.ativa, false) or r.desde + make_interval(mins => rg.offset_min) > now();
    v_vars := jsonb_build_object('turma', r.nome, 'quantas', r.quantas || case when r.quantas = 1 then ' entrega' else ' entregas' end);
    perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars), '/app/escola/turma/' || r.id,
                      rg.codigo || ':' || r.id || ':' || r.pessoa_id || ':' || to_char(now(), 'IYYY-IW'));
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Segurança: escrita só pelo servidor. Questões, códigos e gabarito nunca pro aluno.
-- ---------------------------------------------------------------------
create or replace function cuida_do_modulo(p_nivel uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from escola_niveis n where n.id = p_nivel and tem_permissao(n.igreja_id, '{escola.ver,escola.editar}'))
      or exists (select 1 from escola_turmas t where t.nivel_id = p_nivel and ensina_turma(t.id))
$$;
create or replace function ve_turma(p_turma uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select ensina_turma(p_turma) or exists (select 1 from escola_turmas t where t.id = p_turma and tem_permissao(t.igreja_id, '{escola.ver}'))
$$;
create or replace function estuda_modulo(p_nivel uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from escola_matriculas m join escola_turmas t on t.id = m.turma_id
                 where t.nivel_id = p_nivel and m.pessoa_id = minha_pessoa_id() and m.status <> 'desistente')
$$;
create or replace function estuda_na_turma(p_turma uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from escola_matriculas m where m.turma_id = p_turma and m.pessoa_id = minha_pessoa_id() and m.status <> 'desistente')
$$;

alter table escolas enable row level security;
alter table escola_conteudos enable row level security;
alter table escola_materiais enable row level security;
alter table escola_atividades enable row level security;
alter table escola_questoes enable row level security;
alter table escola_nivel_produtos enable row level security;
alter table escola_material_proprio enable row level security;
alter table escola_turma_atividades enable row level security;
alter table escola_entregas enable row level security;
alter table escola_respostas enable row level security;
alter table escola_checkins enable row level security;
alter table escola_formados enable row level security;

create policy escolas_leitura on escolas for select using (ativa or tem_permissao(igreja_id, '{escola.ver,escola.editar}'));
create policy conteudos_leitura on escola_conteudos for select using (estuda_modulo(nivel_id) or cuida_do_modulo(nivel_id));
create policy materiais_leitura on escola_materiais for select using (
  case when turma_id is null then estuda_modulo(nivel_id) or cuida_do_modulo(nivel_id) else estuda_na_turma(turma_id) or ve_turma(turma_id) end);
create policy atividades_leitura on escola_atividades for select using (cuida_do_modulo(nivel_id));
create policy questoes_leitura on escola_questoes for select using (
  exists (select 1 from escola_atividades a where a.id = atividade_id and cuida_do_modulo(a.nivel_id)));
create policy nivel_produtos_leitura on escola_nivel_produtos for select using (true);
create policy material_proprio_leitura on escola_material_proprio for select using (pessoa_id = minha_pessoa_id());
create policy turma_atividades_leitura on escola_turma_atividades for select using (estuda_na_turma(turma_id) or ve_turma(turma_id));
create policy entregas_leitura on escola_entregas for select using (
  ve_turma(turma_id) or exists (select 1 from escola_matriculas m where m.id = matricula_id and m.pessoa_id = minha_pessoa_id()));
create policy respostas_leitura on escola_respostas for select using (
  exists (select 1 from escola_entregas e where e.id = entrega_id and ve_turma(e.turma_id)));
create policy checkins_leitura on escola_checkins for select using (
  exists (select 1 from escola_aulas a where a.id = aula_id and ensina_turma(a.turma_id)));
create policy formados_leitura on escola_formados for select using (
  pessoa_id = minha_pessoa_id()
  or exists (select 1 from escolas e where e.id = escola_id and tem_permissao(e.igreja_id, '{escola.ver,escola.editar,celulas.ver,celulas.editar}')));

do $$
declare f text;
begin
  foreach f in array array[
    'travar_questoes()', 'nova_versao_atividade(uuid)', 'atividade_incompleta(uuid)', 'marcar_atividades(uuid)', 'gerar_aulas(uuid)',
    'abrir_turma(uuid, text, date, smallint, time, text, boolean, integer, uuid, uuid)', 'marcar_atividade(uuid, uuid, timestamptz, timestamptz)',
    'remarcar_aula(uuid, timestamptz, boolean)', 'concluiu_modulo(uuid, uuid)', 'matricular_aluno(uuid, uuid, boolean)',
    'abrir_checkin(uuid, uuid, integer)', 'fazer_checkin(uuid, uuid, text)', 'salvar_chamada(uuid, uuid[], uuid[])',
    'fechar_nota_prova(uuid, uuid)', 'enviar_atividade(uuid, uuid, text, text, jsonb)', 'corrigir_entrega(uuid, uuid, numeric, text, jsonb, boolean)',
    'decidir_matricula(uuid, status_matricula, uuid, text)', 'pendencias_turma(uuid)', 'encerrar_turma(uuid, uuid)',
    'materiais_da_loja(uuid, uuid)', 'gerar_lembretes_atividades()']
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
revoke all on escola_diario, escola_atividades_turma from anon, authenticated;
grant all on escolas, escola_conteudos, escola_materiais, escola_atividades, escola_questoes, escola_nivel_produtos, escola_material_proprio,
  escola_turma_atividades, escola_entregas, escola_respostas, escola_checkins, escola_formados, escola_diario, escola_atividades_turma to service_role;
