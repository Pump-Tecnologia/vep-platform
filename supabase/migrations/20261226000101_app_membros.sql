-- =====================================================================
-- App dos membros: programação e informações do evento, comunicados,
-- pedidos de cuidado (oração, conversa, batismo, visita, servir), entrada
-- de contas novas e troca de liderança pelo celular.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Evento: o que o participante precisa saber
-- ---------------------------------------------------------------------
create table evento_programacao (
  id          uuid primary key default gen_random_uuid(),
  evento_id   uuid not null references eventos(id) on delete cascade,
  inicio      timestamptz not null,
  fim         timestamptz,
  titulo      text not null check (length(trim(titulo)) between 2 and 120),
  descricao   text,
  local       text,
  conduz      text,                         -- quem prega, ministra ou toca
  tipo        text not null default 'programacao' check (tipo in ('programacao', 'refeicao', 'transporte')),
  so_equipe   boolean not null default false,
  created_at  timestamptz not null default now(),
  check (fim is null or fim > inicio)
);
create index evento_programacao_idx on evento_programacao (evento_id, inicio);

create table evento_informacoes (
  id          uuid primary key default gen_random_uuid(),
  evento_id   uuid not null references eventos(id) on delete cascade,
  tipo        text not null check (tipo in ('levar', 'regra', 'contato', 'arquivo')),
  titulo      text not null check (length(trim(titulo)) between 2 and 160),
  texto       text,
  telefone    text check (telefone is null or telefone ~ '^\d{10,13}$'),
  url         text check (url is null or url ~ '^https://'),
  ordem       smallint not null default 0,
  so_equipe   boolean not null default false,
  created_at  timestamptz not null default now()
);
create index evento_informacoes_idx on evento_informacoes (evento_id, tipo, ordem);

-- ---------------------------------------------------------------------
-- Igreja: onde fica, como contribuir, onde assistir
-- ---------------------------------------------------------------------
alter table igrejas
  add column endereco       text,
  add column pix_chave      text,
  add column pix_nome       text,
  add column youtube_url    text check (youtube_url is null or youtube_url ~ '^https://'),
  add column instagram_url  text check (instagram_url is null or instagram_url ~ '^https://');

-- ---------------------------------------------------------------------
-- Comunicados
-- ---------------------------------------------------------------------
create table comunicados (
  id             uuid primary key default gen_random_uuid(),
  igreja_id      uuid not null references igrejas(id) on delete cascade,
  alvo           text not null check (alvo in ('igreja', 'rede', 'celula', 'ministerio', 'evento', 'turma')),
  alvo_id        uuid,                      -- null só quando o alvo é a igreja
  publico        text not null default 'todos' check (publico in ('todos', 'confirmados', 'pendentes', 'lideres')),
  titulo         text not null check (length(trim(titulo)) between 2 and 120),
  texto          text not null check (length(trim(texto)) between 2 and 4000),
  url            text check (url is null or url ~ '^(https://|/[^/\\])'),
  autor_id       uuid references pessoas(id) on delete set null,
  destinatarios  integer not null default 0,
  publicado_em   timestamptz not null default now(),
  check ((alvo = 'igreja') = (alvo_id is null))
);
create index comunicados_recentes_idx on comunicados (publicado_em desc);
create index comunicados_alvo_idx on comunicados (alvo, alvo_id);

-- Igreja dona do alvo (null = alvo não existe)
create or replace function igreja_do_alvo(p_alvo text, p_alvo_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select case p_alvo
    when 'rede' then (select igreja_id from estruturas where id = p_alvo_id)
    when 'celula' then (select igreja_id from celulas where id = p_alvo_id)
    when 'ministerio' then (select igreja_id from ministerios where id = p_alvo_id)
    when 'evento' then (select igreja_id from eventos where id = p_alvo_id)
    when 'turma' then (select igreja_id from escola_turmas where id = p_alvo_id)
  end
$$;

-- Quem recebe. É a única definição: serve pra notificar e pra montar o mural de cada pessoa,
-- então quem entra na célula hoje também vê o aviso de ontem.
create or replace function publico_do_comunicado(p_igreja uuid, p_alvo text, p_alvo_id uuid, p_publico text) returns setof uuid
language sql stable security definer set search_path = public as $$
  with recursive arvore as (
    select id from estruturas where p_alvo = 'rede' and id = p_alvo_id
    union
    select e.id from estruturas e join arvore a on e.pai_id = a.id
  )
  -- igreja
  select v.pessoa_id from vinculos v where p_alvo = 'igreja' and p_publico <> 'lideres' and v.igreja_id = p_igreja
  union
  select cp.pessoa_id from celula_participantes cp join celulas c on c.id = cp.celula_id
   where p_alvo = 'igreja' and p_publico = 'lideres' and c.igreja_id = p_igreja and c.status = 'ativa'
     and cp.ate is null and cp.funcao in ('lider', 'lider_treinamento')
  union
  select e.responsavel_id from estruturas e
   where p_alvo = 'igreja' and p_publico = 'lideres' and e.igreja_id = p_igreja and e.ativa and e.responsavel_id is not null
  union
  select mm.pessoa_id from ministerio_membros mm join ministerios m on m.id = mm.ministerio_id
   where p_alvo = 'igreja' and p_publico = 'lideres' and m.igreja_id = p_igreja and m.ativo
     and mm.status = 'ativo' and mm.funcao in ('lider', 'auxiliar')
  -- rede ou supervisão, com tudo que tem embaixo
  union
  select cp.pessoa_id from celula_participantes cp join celulas c on c.id = cp.celula_id
   where p_alvo = 'rede' and c.estrutura_id in (select id from arvore) and c.status = 'ativa' and cp.ate is null
     and (p_publico <> 'lideres' or cp.funcao in ('lider', 'lider_treinamento'))
  union
  select e.responsavel_id from estruturas e where e.id in (select id from arvore) and e.responsavel_id is not null
  -- célula
  union
  select cp.pessoa_id from celula_participantes cp
   where p_alvo = 'celula' and cp.celula_id = p_alvo_id and cp.ate is null
     and (p_publico <> 'lideres' or cp.funcao in ('lider', 'lider_treinamento'))
  -- ministério
  union
  select mm.pessoa_id from ministerio_membros mm
   where p_alvo = 'ministerio' and mm.ministerio_id = p_alvo_id and mm.status in ('ativo', 'em_teste')
     and (p_publico <> 'lideres' or mm.funcao in ('lider', 'auxiliar'))
  -- evento: quem vai e quem comprou (pai e mãe recebem o aviso do filho)
  union
  select x.pessoa_id from inscricoes i join pedidos p on p.id = i.pedido_id
   cross join lateral (values (i.pessoa_id), (p.comprador_id)) x(pessoa_id)
   where p_alvo = 'evento' and i.evento_id = p_alvo_id
     and i.status = any (case p_publico when 'confirmados' then '{confirmada}'::status_inscricao[]
                                        when 'pendentes' then '{pendente}'::status_inscricao[]
                                        else '{confirmada,pendente}'::status_inscricao[] end)
  -- turma
  union
  select m.pessoa_id from escola_matriculas m where p_alvo = 'turma' and m.turma_id = p_alvo_id and m.status = 'ativa'
$$;

-- Grava, avisa e devolve quantas pessoas alcança. Quem chama já conferiu a permissão.
create or replace function publicar_comunicado(
  p_igreja uuid, p_alvo text, p_alvo_id uuid, p_publico text,
  p_titulo text, p_texto text, p_url text, p_autor uuid
) returns table (id uuid, destinatarios integer)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_id uuid; v_n integer;
begin
  if p_alvo <> 'igreja' and igreja_do_alvo(p_alvo, p_alvo_id) is distinct from p_igreja then
    raise exception 'O destino do aviso não é desta igreja';
  end if;
  insert into comunicados (igreja_id, alvo, alvo_id, publico, titulo, texto, url, autor_id)
  values (p_igreja, p_alvo, p_alvo_id, p_publico, trim(p_titulo), trim(p_texto), p_url, p_autor)
  returning comunicados.id into v_id;

  create temp table _alcance on commit drop as
    select distinct x as pessoa_id from publico_do_comunicado(p_igreja, p_alvo, p_alvo_id, p_publico) x;
  select count(*) into v_n from _alcance;
  -- Notificação só pra quem tem conta; os outros veem no mural quando entrarem
  insert into notificacoes (pessoa_id, tipo, titulo, corpo, url, chave)
  select a.pessoa_id, 'comunicado', trim(p_titulo), left(trim(p_texto), 180), '/app/avisos#' || v_id, 'comunicado:' || v_id || ':' || a.pessoa_id
  from _alcance a join pessoas pe on pe.id = a.pessoa_id
  where pe.auth_user_id is not null and a.pessoa_id is distinct from p_autor
  on conflict (chave) do nothing;
  drop table _alcance;

  update comunicados set destinatarios = v_n where comunicados.id = v_id;
  return query select v_id, v_n;
end $$;

-- Mural da pessoa: só o que foi endereçado a ela nos últimos 120 dias
create or replace function mural(p_pessoa uuid, p_limite integer default 30)
returns table (id uuid, titulo text, texto text, url text, publicado_em timestamptz, alvo text, de text, autor text)
language sql stable security definer set search_path = public as $$
  select c.id, c.titulo, c.texto, c.url, c.publicado_em, c.alvo,
         case c.alvo when 'igreja' then i.nome
           when 'rede' then (select nome from estruturas where id = c.alvo_id)
           when 'celula' then (select nome from celulas where id = c.alvo_id)
           when 'ministerio' then (select nome from ministerios where id = c.alvo_id)
           when 'evento' then (select nome from eventos where id = c.alvo_id)
           when 'turma' then (select nome from escola_turmas where id = c.alvo_id) end,
         (select nome from pessoas where id = c.autor_id)
  from comunicados c join igrejas i on i.id = c.igreja_id
  where c.publicado_em > now() - interval '120 days'
    and (c.autor_id = p_pessoa
         or exists (select 1 from publico_do_comunicado(c.igreja_id, c.alvo, c.alvo_id, c.publico) x where x = p_pessoa))
  order by c.publicado_em desc
  limit least(p_limite, 100)
$$;

-- ---------------------------------------------------------------------
-- Pedidos da pessoa pra igreja
-- ---------------------------------------------------------------------
create table solicitacoes (
  id              uuid primary key default gen_random_uuid(),
  igreja_id       uuid not null references igrejas(id) on delete cascade,
  pessoa_id       uuid not null references pessoas(id) on delete cascade,
  -- conta: "este cadastro antigo sou eu" · exclusao: apagar meus dados (LGPD)
  tipo            text not null check (tipo in ('oracao', 'conversa', 'batismo', 'visita', 'servir', 'conta', 'exclusao')),
  ministerio_id   uuid references ministerios(id) on delete cascade,       -- servir
  cadastro_id     uuid references pessoas(id) on delete cascade,           -- conta: o cadastro que já existia
  texto           text check (texto is null or length(texto) <= 2000),
  com_lider       boolean not null default false,                          -- o líder da célula também vê
  status          text not null default 'aberta' check (status in ('aberta', 'em_andamento', 'concluida', 'recusada', 'cancelada')),
  responsavel_id  uuid references pessoas(id) on delete set null,
  resposta        text check (resposta is null or length(resposta) <= 2000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check ((tipo = 'servir') = (ministerio_id is not null)),
  check ((tipo = 'conta') = (cadastro_id is not null))
);
create index solicitacoes_fila_idx on solicitacoes (igreja_id, status, created_at);
create index solicitacoes_pessoa_idx on solicitacoes (pessoa_id, created_at desc);
-- Um pedido aberto de cada tipo; oração pode ter vários
create unique index solicitacoes_uma_aberta on solicitacoes (pessoa_id, tipo, coalesce(ministerio_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status in ('aberta', 'em_andamento') and tipo <> 'oracao';
create trigger solicitacoes_updated_at before update on solicitacoes
  for each row execute function set_updated_at();

-- Quem pode atender: liderança do ministério (servir), cadastro (conta e exclusão) ou cuidado (o resto).
-- O conteúdo nunca vai na notificação: ela aparece na tela bloqueada.
create or replace function avisar_solicitacao() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_titulo text; v_perm text;
begin
  v_titulo := case new.tipo when 'oracao' then 'Novo pedido de oração' when 'conversa' then 'Alguém quer conversar'
    when 'batismo' then 'Alguém quer se batizar' when 'visita' then 'Novo pedido de visita'
    when 'servir' then 'Alguém quer servir no ministério' when 'conta' then 'Conta nova pra conferir'
    else 'Pedido pra apagar dados' end;
  v_perm := case when new.tipo in ('conta', 'exclusao') then 'pessoas.editar' else 'pessoas.cuidar' end;
  insert into notificacoes (pessoa_id, tipo, titulo, corpo, url, chave)
  select x.id, 'solicitacao', v_titulo, 'Toque pra ver e responder.', '/app/equipe/pedidos', 'solicitacao:' || new.id || ':' || x.id
  from (
    select a.pessoa_id as id from acessos a join perfis pf on pf.id = a.perfil_id
      join igrejas i on i.organizacao_id = pf.organizacao_id and i.id = new.igreja_id
     where new.tipo <> 'servir' and (a.igreja_id is null or a.igreja_id = new.igreja_id)
       and (pf.acesso_total or v_perm = any (pf.permissoes))
    union
    select mm.pessoa_id from ministerio_membros mm
     where new.tipo = 'servir' and mm.ministerio_id = new.ministerio_id and mm.status = 'ativo' and mm.funcao in ('lider', 'auxiliar')
    union
    select l.pessoa_id from celula_participantes eu join celula_participantes l on l.celula_id = eu.celula_id
     where new.com_lider and eu.pessoa_id = new.pessoa_id and eu.ate is null and l.ate is null and l.funcao = 'lider'
  ) x where x.id <> new.pessoa_id
  on conflict (chave) do nothing;
  return null;
end $$;
create trigger solicitacoes_avisar after insert on solicitacoes
  for each row execute function avisar_solicitacao();

-- ---------------------------------------------------------------------
-- Entrada: junta a conta nova com o cadastro que a igreja já tinha
-- ---------------------------------------------------------------------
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

  -- Qualquer outro vínculo (célula, ministério...) impede a exclusão silenciosa
  if exists (select 1 from celula_participantes where pessoa_id = nova.id)
     or exists (select 1 from ministerio_membros where pessoa_id = nova.id)
     or exists (select 1 from escola_matriculas where pessoa_id = nova.id) then
    raise exception 'A conta nova já participa de célula, ministério ou escola: junte pelo painel';
  end if;
  delete from pessoas where id = nova.id;
  update pessoas set auth_user_id = nova.auth_user_id, email = coalesce(nova.email, email), cpf = coalesce(cpf, nova.cpf),
         data_nascimento = coalesce(data_nascimento, nova.data_nascimento), sexo = coalesce(sexo, nova.sexo)
   where id = antiga.id;
end $$;

-- ---------------------------------------------------------------------
-- Liderança
-- ---------------------------------------------------------------------
-- Troca o papel de alguém na célula. Vindo de outra célula, a pessoa muda pra cá.
-- p_no_lugar_de: líder que passa a ser membro (null = soma mais um líder, como num casal).
create or replace function definir_funcao_celula(p_celula uuid, p_pessoa uuid, p_funcao funcao_celula, p_no_lugar_de uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_igreja uuid; v_atual celula_participantes;
begin
  select igreja_id into v_igreja from celulas where id = p_celula and status = 'ativa' for update;
  if not found then raise exception 'Célula não encontrada'; end if;
  select * into v_atual from celula_participantes where pessoa_id = p_pessoa and ate is null for update;
  if found and v_atual.celula_id <> p_celula then
    if v_atual.funcao = 'lider' then raise exception 'Essa pessoa lidera outra célula. Troque o líder de lá primeiro'; end if;
    update celula_participantes set ate = current_date where id = v_atual.id;
    v_atual := null;
  end if;
  if v_atual.id is not null then
    update celula_participantes set funcao = p_funcao where id = v_atual.id;
  else
    insert into celula_participantes (celula_id, pessoa_id, funcao) values (p_celula, p_pessoa, p_funcao);
  end if;
  if p_no_lugar_de is not null and p_no_lugar_de <> p_pessoa then
    update celula_participantes set funcao = 'membro' where celula_id = p_celula and pessoa_id = p_no_lugar_de and ate is null;
  end if;
  if not exists (select 1 from celula_participantes where celula_id = p_celula and ate is null and funcao = 'lider') then
    raise exception 'A célula precisa de um líder';
  end if;
  insert into vinculos (pessoa_id, igreja_id, status) values (p_pessoa, v_igreja, 'membro')
  on conflict (pessoa_id, igreja_id) do update set status = 'membro';
end $$;

-- ---------------------------------------------------------------------
-- Lembretes do evento
-- ---------------------------------------------------------------------
insert into regras_lembrete (igreja_id, codigo, offset_min, titulo, corpo) values
  (null, 'evento_vespera', -1440, '{evento} é amanhã', 'Seu ingresso e a programação estão no app. Abre uma vez com internet que ele funciona sem sinal.'),
  (null, 'evento_onibus',   -180, 'Ônibus às {hora}', '{onibus} sai de {local}. Leva o QR code do ingresso.');

create or replace function gerar_lembretes_eventos() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer := 0; r record; rg regras_lembrete; v_vars jsonb; v_quando timestamptz;
begin
  for r in
    select distinct e.id, e.nome, e.igreja_id, e.inicio, x.pessoa_id
    from eventos e join inscricoes i on i.evento_id = e.id and i.status = 'confirmada' join pedidos p on p.id = i.pedido_id
    cross join lateral (values (i.pessoa_id), (p.comprador_id)) x(pessoa_id)
    join pessoas pe on pe.id = x.pessoa_id and pe.auth_user_id is not null
    where e.status = 'publicado' and e.inicio between now() and now() + interval '3 days'
  loop
    rg := regra_efetiva(r.igreja_id, 'evento_vespera');
    continue when not coalesce(rg.ativa, false);
    v_quando := r.inicio + make_interval(mins => rg.offset_min);
    continue when v_quando > now() or v_quando < now() - interval '12 hours';
    v_vars := jsonb_build_object('evento', r.nome);
    perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      '/app/eventos/' || r.id, rg.codigo || ':' || r.id || ':' || r.pessoa_id, v_quando);
    n := n + 1;
  end loop;

  for r in
    select distinct e.id, e.igreja_id, o.id as onibus_id, o.nome, o.saida_em, coalesce(o.local_saida, o.cidade_saida) as local, x.pessoa_id
    from onibus o join eventos e on e.id = o.evento_id join inscricoes i on i.onibus_id = o.id and i.status = 'confirmada' join pedidos p on p.id = i.pedido_id
    cross join lateral (values (i.pessoa_id), (p.comprador_id)) x(pessoa_id)
    join pessoas pe on pe.id = x.pessoa_id and pe.auth_user_id is not null
    where e.status = 'publicado' and o.saida_em between now() and now() + interval '2 days'
  loop
    rg := regra_efetiva(r.igreja_id, 'evento_onibus');
    continue when not coalesce(rg.ativa, false);
    v_quando := r.saida_em + make_interval(mins => rg.offset_min);
    continue when v_quando > now();
    v_vars := jsonb_build_object('hora', to_char(r.saida_em at time zone 'America/Sao_Paulo', 'HH24:MI'), 'onibus', r.nome, 'local', r.local);
    perform notificar(r.pessoa_id, rg.codigo, preencher(rg.titulo, v_vars), preencher(rg.corpo, v_vars),
                      '/app/eventos/' || r.id, rg.codigo || ':' || r.onibus_id || ':' || r.pessoa_id, v_quando);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Permissões novas: pessoas.avisar e pessoas.cuidar
-- ---------------------------------------------------------------------
-- Pedido de oração e conversa é assunto delicado: Secretaria manda aviso, mas não lê.
-- Quem cuida entra pelo perfil Pastoral.
update perfis set permissoes = permissoes || '{pessoas.avisar}'
 where nome = 'Secretaria' and not permissoes @> '{pessoas.avisar}';

create or replace function perfil_pastoral(p_org uuid) returns void
language sql security definer set search_path = public as $$
  insert into perfis (organizacao_id, nome, descricao, permissoes) values
    (p_org, 'Pastoral', 'Avisos e pedidos de oração, conversa, batismo e visita.', '{pessoas.ver,pessoas.avisar,pessoas.cuidar}')
  on conflict (organizacao_id, nome) do nothing;
  update perfis set permissoes = permissoes || '{pessoas.avisar}'
   where organizacao_id = p_org and nome = 'Secretaria' and not permissoes @> '{pessoas.avisar}'
$$;
select perfil_pastoral(id) from organizacoes;
create or replace function organizacao_nova() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform criar_perfis_padrao(new.id); perform perfil_pastoral(new.id); return null; end $$;

-- ---------------------------------------------------------------------
-- Segurança
-- ---------------------------------------------------------------------
alter table evento_programacao enable row level security;
alter table evento_informacoes enable row level security;
alter table comunicados enable row level security;
alter table solicitacoes enable row level security;

create policy programacao_publica on evento_programacao for select using (
  not so_equipe and exists (select 1 from eventos e where e.id = evento_id and e.status in ('publicado', 'encerrado')));
create policy programacao_equipe on evento_programacao for all using (tem_permissao(evento_igreja(evento_id), '{eventos.editar}'))
  with check (tem_permissao(evento_igreja(evento_id), '{eventos.editar}'));
create policy informacoes_publica on evento_informacoes for select using (
  not so_equipe and exists (select 1 from eventos e where e.id = evento_id and e.status in ('publicado', 'encerrado')));
create policy informacoes_equipe on evento_informacoes for all using (tem_permissao(evento_igreja(evento_id), '{eventos.editar}'))
  with check (tem_permissao(evento_igreja(evento_id), '{eventos.editar}'));
create policy comunicados_leitura on comunicados for select using (
  autor_id = minha_pessoa_id() or tem_permissao(igreja_id, '{pessoas.avisar}'));
create policy solicitacoes_propria on solicitacoes for select using (pessoa_id = minha_pessoa_id());

-- Dizem ou mudam coisa de qualquer pessoa: só o servidor chama
do $$
declare f text;
begin
  foreach f in array array[
    'igreja_do_alvo(text, uuid)', 'publico_do_comunicado(uuid, text, uuid, text)',
    'publicar_comunicado(uuid, text, uuid, text, text, text, text, uuid)', 'mural(uuid, integer)',
    'unir_conta(uuid, uuid)', 'definir_funcao_celula(uuid, uuid, funcao_celula, uuid)',
    'gerar_lembretes_eventos()', 'perfil_pastoral(uuid)']
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant all on evento_programacao, evento_informacoes, comunicados, solicitacoes to service_role;
