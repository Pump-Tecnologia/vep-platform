-- =====================================================================
-- Acessos do painel: perfil (o que pode) + igreja (onde pode).
--
-- Permissão = 'area.acao' (catálogo em src/lib/permissoes.ts).
-- Perfil    = conjunto de permissões, por organização, editável no painel.
-- Acesso    = pessoa + perfil + igreja (null = todas as igrejas da organização).
--
-- Quem lidera rede ou ministério NÃO precisa de perfil: o alcance vem de
-- estruturas.responsavel_id e ministerio_membros.funcao.
--
-- Substitui a tabela papeis, que fica só como histórico (ninguém mais lê).
-- =====================================================================

create table perfis (
  id              uuid primary key default gen_random_uuid(),
  organizacao_id  uuid not null references organizacoes(id) on delete cascade,
  nome            text not null check (length(trim(nome)) between 2 and 60),
  descricao       text,
  acesso_total    boolean not null default false,   -- tudo, inclusive o que ainda vai ser criado
  permissoes      text[] not null default '{}',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organizacao_id, nome)
);
create trigger perfis_updated_at before update on perfis
  for each row execute function set_updated_at();

create table acessos (
  id              uuid primary key default gen_random_uuid(),
  pessoa_id       uuid not null references pessoas(id) on delete cascade,
  perfil_id       uuid not null references perfis(id) on delete cascade,
  igreja_id       uuid references igrejas(id) on delete cascade,  -- null = todas da organização do perfil
  concedido_por   uuid references pessoas(id) on delete set null,
  created_at      timestamptz not null default now(),
  unique nulls not distinct (pessoa_id, perfil_id, igreja_id)
);
create index acessos_perfil_idx on acessos (perfil_id);

-- A igreja do acesso precisa ser da mesma organização do perfil
create or replace function acessos_mesma_organizacao() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.igreja_id is not null and not exists (
    select 1 from perfis pf join igrejas i on i.organizacao_id = pf.organizacao_id
    where pf.id = new.perfil_id and i.id = new.igreja_id
  ) then
    raise exception 'O perfil é de outra organização';
  end if;
  return new;
end $$;
create trigger acessos_organizacao before insert or update on acessos
  for each row execute function acessos_mesma_organizacao();

-- Nunca deixar a organização sem ninguém com acesso total em todas as igrejas.
-- Trava a organização antes de contar: dois administradores se removendo ao mesmo tempo não passam.
create or replace function exigir_administrador() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_era_admin boolean;
begin
  if tg_table_name = 'acessos' then
    select pf.organizacao_id, pf.acesso_total and old.igreja_id is null into v_org, v_era_admin
      from perfis pf where pf.id = old.perfil_id;
  else
    v_org := old.organizacao_id;
    v_era_admin := old.acesso_total;
  end if;
  if not coalesce(v_era_admin, false) then return null; end if;
  perform 1 from organizacoes where id = v_org for update;
  if found and not exists (
    select 1 from acessos a join perfis pf on pf.id = a.perfil_id
    where pf.organizacao_id = v_org and pf.acesso_total and a.igreja_id is null
  ) then
    raise exception 'A organização precisa de pelo menos um administrador geral';
  end if;
  return null;
end $$;
create constraint trigger acessos_administrador after update or delete on acessos
  deferrable initially immediate for each row execute function exigir_administrador();
create constraint trigger perfis_administrador after update or delete on perfis
  deferrable initially immediate for each row execute function exigir_administrador();

-- ---------------------------------------------------------------------
-- Leitura das permissões
-- ---------------------------------------------------------------------
-- '*' = acesso total naquela igreja
create or replace function acessos_efetivos(p_pessoa uuid)
returns table (igreja_id uuid, permissao text)
language sql stable security definer set search_path = public as $$
  select distinct i.id, p.permissao
  from acessos a
  join perfis pf on pf.id = a.perfil_id
  join igrejas i on i.organizacao_id = pf.organizacao_id and i.ativa and (a.igreja_id is null or a.igreja_id = i.id)
  cross join lateral unnest(case when pf.acesso_total then array['*'] else pf.permissoes end) as p(permissao)
  where a.pessoa_id = p_pessoa
$$;

create or replace function pessoa_pode(p_pessoa uuid, p_igreja uuid, p_permissoes text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from acessos_efetivos(p_pessoa) e
                 where e.igreja_id = p_igreja and (e.permissao = '*' or e.permissao = any (p_permissoes)))
$$;

-- Usada nas policies (RLS): a pessoa logada tem alguma destas permissões na igreja?
create or replace function tem_permissao(p_igreja uuid, p_permissoes text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select pessoa_pode(minha_pessoa_id(), p_igreja, p_permissoes)
$$;

-- As duas primeiras dizem o que QUALQUER pessoa pode: só o servidor consulta.
revoke execute on function acessos_efetivos(uuid) from public, anon, authenticated;
revoke execute on function pessoa_pode(uuid, uuid, text[]) from public, anon, authenticated;
grant execute on function acessos_efetivos(uuid) to service_role;
grant execute on function pessoa_pode(uuid, uuid, text[]) to service_role;

-- ---------------------------------------------------------------------
-- Perfis de partida (toda organização nasce com eles; dá pra editar depois)
-- ---------------------------------------------------------------------
create or replace function criar_perfis_padrao(p_org uuid) returns void
language sql security definer set search_path = public as $$
  insert into perfis (organizacao_id, nome, descricao, acesso_total, permissoes) values
    (p_org, 'Administrador', 'Vê e faz tudo, inclusive dar acesso pra outras pessoas.', true, '{}'),
    (p_org, 'Secretaria', 'Cadastro, células, escola e operação dos eventos.', false,
      '{pessoas.ver,pessoas.editar,celulas.ver,celulas.editar,celulas.estudos,escola.ver,escola.editar,ministerios.ver,eventos.ver,eventos.editar,eventos.vender,eventos.checkin,financeiro.ver,financeiro.baixar,financeiro.cancelar}'),
    (p_org, 'Financeiro', 'Pedidos, pagamentos, reembolsos e caixa.', false,
      '{eventos.ver,loja.caixa,financeiro.ver,financeiro.baixar,financeiro.cancelar,financeiro.reembolsar}'),
    (p_org, 'Vendedor', 'Balcão dos eventos e loja.', false,
      '{eventos.ver,eventos.vender,loja.vender,loja.produtos,loja.caixa,financeiro.baixar}'),
    (p_org, 'Check-in', 'Só a entrada dos eventos.', false, '{eventos.ver,eventos.checkin}')
  on conflict (organizacao_id, nome) do nothing
$$;

create or replace function organizacao_nova() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform criar_perfis_padrao(new.id); return null; end $$;
create trigger organizacoes_perfis after insert on organizacoes
  for each row execute function organizacao_nova();

select criar_perfis_padrao(id) from organizacoes;

-- Dá um perfil pelo nome (scripts e primeiro acesso). p_todas = todas as igrejas da organização.
create or replace function conceder_acesso(p_pessoa uuid, p_igreja uuid, p_perfil text, p_todas boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v_perfil uuid;
begin
  select pf.id into v_perfil from perfis pf join igrejas i on i.organizacao_id = pf.organizacao_id
   where i.id = p_igreja and pf.nome = p_perfil;
  if v_perfil is null then raise exception 'Perfil "%" não existe nesta organização', p_perfil; end if;
  insert into acessos (pessoa_id, perfil_id, igreja_id)
  values (p_pessoa, v_perfil, case when p_todas then null else p_igreja end)
  on conflict do nothing;
end $$;
revoke execute on function conceder_acesso(uuid, uuid, text, boolean) from public, anon, authenticated;
revoke execute on function criar_perfis_padrao(uuid) from public, anon, authenticated;
grant execute on function conceder_acesso(uuid, uuid, text, boolean) to service_role;
grant execute on function criar_perfis_padrao(uuid) to service_role;

-- Quem já tinha papel continua com o mesmo alcance. Admin da SEDE vira administrador geral.
select conceder_acesso(pa.pessoa_id, pa.igreja_id,
         case pa.papel when 'admin' then 'Administrador' when 'secretaria' then 'Secretaria'
                       when 'financeiro' then 'Financeiro' when 'vendedor' then 'Vendedor' else 'Check-in' end,
         pa.papel = 'admin' and i.sede_id is null)
from papeis pa join igrejas i on i.id = pa.igreja_id;

comment on table papeis is 'DESCONTINUADA: substituída por perfis + acessos. Mantida só como histórico.';

-- ---------------------------------------------------------------------
-- Regras que olhavam papeis passam a olhar permissões
-- ---------------------------------------------------------------------
create or replace function supervisiona_celula(p_celula uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from celulas c where c.id = p_celula
                 and c.estrutura_id in (select minhas_estruturas()))
      or tem_permissao(celula_igreja(p_celula), '{celulas.editar}')
$$;

create or replace function ensina_turma(p_turma uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from escola_turmas t where t.id = p_turma
                 and (t.professor_id = minha_pessoa_id() or t.coordenador_id = minha_pessoa_id()
                      or tem_permissao(t.igreja_id, '{escola.editar}')
                      or exists (select 1 from escola_turma_professores tp
                                 where tp.turma_id = t.id and tp.pessoa_id = minha_pessoa_id())))
$$;

create or replace function lidera_ministerio(p_pessoa uuid, p_ministerio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from ministerio_membros mm
    where mm.ministerio_id = p_ministerio and mm.pessoa_id = p_pessoa
      and mm.funcao in ('lider', 'auxiliar') and mm.status = 'ativo'
  ) or exists (
    select 1 from ministerios m
    where m.id = p_ministerio and pessoa_pode(p_pessoa, m.igreja_id, '{ministerios.editar}')
  )
$$;

-- Policies: troca tem_papel(igreja, '{papel}') por tem_permissao(igreja, '{area.acao}'),
-- mantendo o resto da expressão. Policy fora desta lista derruba a migração de propósito.
do $$
declare
  mapa constant jsonb := '{
    "acompanhamentos_leitura": "celulas.ver", "acompanhamentos_upd": "celulas.editar",
    "autorizacoes_equipe": "eventos.ver,eventos.checkin",
    "celulas_admin": "celulas.editar", "checkins_equipe": "eventos.checkin",
    "discipulados_escrita": "celulas.editar", "discipulados_leitura": "celulas.ver",
    "niveis_admin": "escola.editar", "turma_prof_admin": "escola.editar", "turmas_admin": "escola.editar",
    "estruturas_admin": "celulas.editar", "estruturas_leitura": "celulas.ver",
    "estudos_escrita": "celulas.estudos", "estudos_leitura": "celulas.ver,celulas.estudos",
    "eventos_equipe": "eventos.editar", "tipos_equipe": "eventos.editar", "lotes_equipe": "eventos.editar",
    "precos_equipe": "eventos.editar", "onibus_equipe": "eventos.editar", "quartos_equipe": "eventos.editar",
    "historico_equipe": "financeiro.ver", "igrejas_admin": "config.igrejas", "lojas_admin": "config.igrejas",
    "inscricoes_equipe": "eventos.editar,eventos.vender",
    "itens_equipe": "loja.vender", "itens_leitura": "loja.vender,loja.caixa,financeiro.ver",
    "pagamentos_equipe": "financeiro.ver,loja.caixa",
    "papeis_admin": "config.acessos", "papeis_leitura": "config.acessos",
    "pedidos_equipe": "eventos.vender,loja.vender,financeiro.baixar",
    "pessoas_equipe": "pessoas.ver", "pessoas_secretaria_upd": "pessoas.editar",
    "vinculos_escrita": "pessoas.editar", "vinculos_leitura": "pessoas.ver",
    "produtos_equipe": "loja.produtos", "variacoes_equipe": "loja.produtos",
    "reembolsos_equipe": "financeiro.ver", "regras_admin": "config.lembretes",
    "regua_equipe": "config.lembretes",
    "saude_criterios_admin": "celulas.editar", "trilha_etapas_admin": "celulas.editar"
  }';
  r record; v_perm text; v_sql text;
begin
  for r in select tablename, policyname, qual, with_check from pg_policies
            where schemaname = 'public' and (qual like '%tem_papel(%' or with_check like '%tem_papel(%')
  loop
    v_perm := mapa ->> r.policyname;
    if v_perm is null then raise exception 'Policy % (%) sem permissão mapeada', r.policyname, r.tablename; end if;
    v_sql := format('alter policy %I on %I', r.policyname, r.tablename);
    if r.qual is not null then v_sql := v_sql || ' using (' || r.qual || ')'; end if;
    if r.with_check is not null then v_sql := v_sql || ' with check (' || r.with_check || ')'; end if;
    v_sql := regexp_replace(v_sql, '''\{[a-z,]*\}''::papel_igreja\[\]', quote_literal('{' || v_perm || '}') || '::text[]', 'g');
    v_sql := replace(v_sql, 'tem_papel(', 'tem_permissao(');
    execute v_sql;
  end loop;
end $$;
drop function tem_papel(uuid, papel_igreja[]);

-- Leitura separada da escrita onde a policy antiga juntava as duas
create policy pedidos_ver on pedidos for select using (tem_permissao(igreja_id, '{financeiro.ver}'));
create policy inscricoes_ver on inscricoes for select using (tem_permissao(evento_igreja(evento_id), '{eventos.ver,eventos.checkin}'));
create policy quartos_ver on quartos for select using (tem_permissao(evento_igreja(evento_id), '{eventos.ver,eventos.checkin}'));

alter table perfis enable row level security;
alter table acessos enable row level security;
-- Escrita só pelo servidor (as regras de quem pode dar o quê ficam em src/lib/acessos.ts).
create policy acessos_leitura on acessos for select using (pessoa_id = minha_pessoa_id());
create policy perfis_leitura on perfis for select using (
  exists (select 1 from acessos a where a.perfil_id = perfis.id and a.pessoa_id = minha_pessoa_id()));
