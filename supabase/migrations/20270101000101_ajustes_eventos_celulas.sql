-- =====================================================================
-- Ajustes pedidos em 24/12: nome da célula segue a rede com versão,
-- integrante vê só a própria rede, alojamento em barraca ou quarto, lotes
-- antes da compra, infos úteis do evento e quem já comprou.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Nome da célula: rede + versão (Continuadores 1.0, 2.0...).
-- versao preenchida = o nome é do banco. Vazio = nome livre, como antes.
-- Número de célula encerrada não volta: a 2.0 é sempre a mesma célula.
-- ---------------------------------------------------------------------
alter table celulas add column versao smallint check (versao between 1 and 9999);

-- A rede é o topo da árvore: a célula pode estar pendurada numa supervisão
create or replace function rede_de(p_estrutura uuid) returns uuid
language sql stable security definer set search_path = public as $$
  with recursive acima as (
    select id, pai_id, 1 as passo from estruturas where id = p_estrutura
    union all
    select e.id, e.pai_id, a.passo + 1 from estruturas e join acima a on e.id = a.pai_id where a.passo < 20
  )
  select id from acima where pai_id is null limit 1
$$;

create or replace function nome_da_celula(p_rede uuid, p_numero integer) returns text
language sql stable security definer set search_path = public as $$
  select regexp_replace(trim(nome), '^rede\s+', '', 'i') || ' ' || p_numero || '.0' from estruturas where id = p_rede
$$;

create or replace function celula_nome_pela_rede() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_rede uuid; v_mudou boolean := false;
begin
  if tg_op = 'UPDATE' and new.versao is not null and old.versao is not null then
    v_mudou := rede_de(new.estrutura_id) is distinct from rede_de(old.estrutura_id);
  end if;
  if new.versao is null and nullif(trim(new.nome), '') is not null then return new; end if;   -- nome livre
  v_rede := rede_de(new.estrutura_id);
  if v_rede is null then raise exception 'CELULA: escolha a rede pra célula ganhar o nome'; end if;
  perform 1 from estruturas where id = v_rede for update;   -- duas células novas ao mesmo tempo não pegam o mesmo número
  if new.versao is null or v_mudou then   -- célula nova, ou foi pra outra rede: próxima versão de lá
    select coalesce(max(versao), 0) + 1 into new.versao from celulas where rede_de(estrutura_id) = v_rede and id <> new.id;
  elsif exists (select 1 from celulas where rede_de(estrutura_id) = v_rede and versao = new.versao and id <> new.id) then
    raise exception 'CELULA: já existe a %', nome_da_celula(v_rede, new.versao);
  end if;
  new.nome := nome_da_celula(v_rede, new.versao);
  return new;
end $$;
create trigger celula_nome_pela_rede before insert or update of nome, versao, estrutura_id on celulas
  for each row execute function celula_nome_pela_rede();

-- Rede mudou de nome: as células numeradas acompanham
create or replace function rede_renomeia_celulas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update celulas set nome = nome where versao is not null and rede_de(estrutura_id) = new.id;
  return null;
end $$;
create trigger rede_renomeia_celulas after update of nome on estruturas
  for each row when (new.pai_id is null and new.nome <> old.nome) execute function rede_renomeia_celulas();

-- Põe a rede inteira no padrão. Quem já se chama "Continuadores 3.0" fica com o 3;
-- as outras entram nos números seguintes, da mais antiga pra mais nova.
create or replace function numerar_rede(p_rede uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare c record; v_base text; n integer := 0; v_num integer;
begin
  select regexp_replace(trim(nome), '^rede\s+', '', 'i') into v_base from estruturas where id = p_rede and pai_id is null for update;
  if not found then raise exception 'CELULA: escolha uma rede, não uma supervisão'; end if;
  for c in
    select id, case when lower(regexp_replace(trim(nome), '^rede\s+', '', 'i')) ~ ('^' || regexp_replace(lower(v_base), '([^[:alnum:][:space:]])', '\\\1', 'g') || '\s+\d{1,4}(\.0)?$')
                    then substring(nome from '(\d{1,4})(?:\.0)?\s*$')::int end as tem
      from celulas where versao is null and rede_de(estrutura_id) = p_rede order by 2 nulls last, inicio, created_at, id
  loop
    v_num := c.tem;
    if v_num is null or v_num = 0 or exists (select 1 from celulas where rede_de(estrutura_id) = p_rede and versao = v_num) then
      select coalesce(max(versao), 0) + 1 into v_num from celulas where rede_de(estrutura_id) = p_rede;
    end if;
    update celulas set versao = v_num where id = c.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Antes qualquer um lia toda célula ativa. A busca pública passa pelo servidor.
drop policy celulas_leitura on celulas;
create policy celulas_leitura on celulas for select using (
  participa_celula(id) or lidera_celula(id) or supervisiona_celula(id) or tem_permissao(igreja_id, '{celulas.ver}'));

-- ---------------------------------------------------------------------
-- Alojamento: o evento diz o que oferece e, com mais de uma opção, a
-- pessoa escolhe na inscrição. `quartos` guarda os dois tipos.
-- ---------------------------------------------------------------------
alter table eventos add column alojamentos text[] not null default '{quarto}'
  check (alojamentos <@ '{quarto,barraca}' and cardinality(alojamentos) between 1 and 2);   -- só vale com tem_hospedagem
alter table quartos add column tipo text not null default 'quarto' check (tipo in ('quarto', 'barraca'));
alter table inscricoes add column alojamento text check (alojamento in ('quarto', 'barraca'));   -- vazio = não escolheu

-- Igual à de 20261223000101, mais o tipo de alojamento
create or replace function validar_quarto() returns trigger
language plpgsql security definer set search_path = public as $$
declare q quartos; v_ocupados integer; v_sexo sexo;
begin
  if new.quarto_id is null or new.status = 'cancelada' then return new; end if;
  if tg_op = 'UPDATE' and new.quarto_id is not distinct from old.quarto_id and new.alojamento is not distinct from old.alojamento and old.status <> 'cancelada' then
    return new;
  end if;
  select * into q from quartos where id = new.quarto_id for update;
  if q.evento_id <> new.evento_id then raise exception 'Quarto de outro evento.'; end if;
  if new.alojamento is not null and new.alojamento <> q.tipo then
    raise exception '% é %, e a pessoa escolheu %.', q.nome, q.tipo, new.alojamento using errcode = 'P0001';
  end if;
  select count(*) into v_ocupados from inscricoes
   where quarto_id = new.quarto_id and status <> 'cancelada' and id <> new.id;
  if v_ocupados >= q.capacidade then
    raise exception 'Quarto % está cheio (% vagas).', q.nome, q.capacidade using errcode = 'P0001';
  end if;
  if q.sexo is not null then
    select sexo into v_sexo from pessoas where id = new.pessoa_id;
    if v_sexo is distinct from q.sexo then
      raise exception 'Quarto % é só %.', q.nome, case q.sexo when 'M' then 'masculino' else 'feminino' end
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
drop trigger inscricoes_validar_quarto on inscricoes;
create trigger inscricoes_validar_quarto before insert or update of quarto_id, status, alojamento on inscricoes
  for each row execute function validar_quarto();

-- Igual à de 20261226000201, mais o alojamento
create or replace function repetir_evento(p_evento uuid, p_nome text, p_slug text, p_inicio timestamptz)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  o eventos;
  v_novo uuid;
  v_desloca interval;
  v_dias integer;
begin
  select * into strict o from eventos where id = p_evento;
  v_desloca := p_inicio - o.inicio;
  v_dias := (p_inicio at time zone 'America/Sao_Paulo')::date - (o.inicio at time zone 'America/Sao_Paulo')::date;

  insert into eventos (igreja_id, slug, nome, descricao, local, inicio, fim, status, capa_url, max_parcelas,
                       exige_autorizacao_menor, idade_maioridade, tem_onibus, tem_hospedagem, cor, icone, alcance, tem_inscricao, alojamentos)
  values (o.igreja_id, p_slug, p_nome, o.descricao, o.local, p_inicio, o.fim + v_desloca, 'rascunho', o.capa_url, o.max_parcelas,
          o.exige_autorizacao_menor, o.idade_maioridade, o.tem_onibus, o.tem_hospedagem, o.cor, o.icone, o.alcance, o.tem_inscricao, o.alojamentos)
  returning id into v_novo;

  insert into tipos_ingresso (evento_id, nome, idade_min, idade_max, ordem)
  select v_novo, nome, idade_min, idade_max, ordem from tipos_ingresso where evento_id = p_evento;
  insert into lotes (evento_id, nome, ordem, inicio, fim, vagas)
  select v_novo, nome, ordem, inicio + v_desloca, fim + v_desloca, vagas from lotes where evento_id = p_evento;
  insert into precos (lote_id, tipo_ingresso_id, valor_centavos)
  select ln.id, tn.id, p.valor_centavos
    from precos p
    join lotes l on l.id = p.lote_id and l.evento_id = p_evento
    join tipos_ingresso t on t.id = p.tipo_ingresso_id
    join lotes ln on ln.evento_id = v_novo and ln.ordem = l.ordem
    join lateral (select id from tipos_ingresso x where x.evento_id = v_novo and x.nome = t.nome and x.ordem = t.ordem limit 1) tn on true
  on conflict do nothing;
  insert into onibus (evento_id, nome, cidade_saida, local_saida, saida_em, capacidade)
  select v_novo, nome, cidade_saida, local_saida, saida_em + v_desloca, capacidade from onibus where evento_id = p_evento;
  insert into quartos (evento_id, nome, capacidade, sexo, observacao, bloco, ordem, reservado_equipe, tipo)
  select v_novo, nome, capacidade, sexo, observacao, bloco, ordem, reservado_equipe, tipo from quartos where evento_id = p_evento;
  insert into evento_programacao (evento_id, inicio, fim, titulo, descricao, local, conduz, tipo, so_equipe)
  select v_novo, inicio + v_desloca, fim + v_desloca, titulo, descricao, local, conduz, tipo, so_equipe from evento_programacao where evento_id = p_evento;
  insert into evento_informacoes (evento_id, tipo, titulo, texto, telefone, url, ordem, so_equipe)
  select v_novo, tipo, titulo, texto, telefone, url, ordem, so_equipe from evento_informacoes where evento_id = p_evento;
  insert into tarefas (evento_id, titulo, prazo, responsavel_id)
  select v_novo, titulo, prazo + v_dias, responsavel_id from tarefas where evento_id = p_evento;
  insert into evento_equipe (evento_id, pessoa_id, papel)
  select v_novo, pessoa_id, papel from evento_equipe where evento_id = p_evento;
  return v_novo;
end $$;

-- ---------------------------------------------------------------------
-- Antes da compra: todos os lotes, na ordem, com a situação de cada um
-- ---------------------------------------------------------------------
create or replace function lotes_do_evento(p_evento uuid)
returns table (id uuid, nome text, inicio timestamptz, fim timestamptz, situacao text, restam integer, precos jsonb)
language sql stable security definer set search_path = public as $$
  select l.id, l.nome, l.inicio, l.fim,
         case when l.id = (lote_vigente(p_evento)).id then 'atual' when now() >= l.fim then 'encerrado'
              when x.restam = 0 then 'esgotado' else 'futuro' end,
         x.restam,
         coalesce((select jsonb_agg(jsonb_build_object('tipo_id', t.id, 'nome', t.nome, 'idade_min', t.idade_min, 'idade_max', t.idade_max,
                                                       'valor_centavos', p.valor_centavos) order by t.ordem)
                   from precos p join tipos_ingresso t on t.id = p.tipo_ingresso_id where p.lote_id = l.id), '[]')
  from lotes l
  cross join lateral (select case when l.vagas is not null then
    greatest(l.vagas - (select count(*) from inscricoes i where i.lote_id = l.id and i.status <> 'cancelada'), 0)::int end as restam) x
  where l.evento_id = p_evento order by l.ordem
$$;

-- Infos úteis: como chegar, alimentação, horários da casa
alter table evento_informacoes drop constraint evento_informacoes_tipo_check;
alter table evento_informacoes add constraint evento_informacoes_tipo_check check (tipo in ('util', 'levar', 'regra', 'contato', 'arquivo'));

-- ---------------------------------------------------------------------
-- Quem já comprou e quem não. Sem valores. p_igrejas = membros e
-- frequentadores dessas igrejas; p_celulas = só a gente dessas células.
-- ---------------------------------------------------------------------
create or replace function compras_do_evento(p_evento uuid, p_igrejas uuid[], p_celulas uuid[])
returns table (pessoa_id uuid, nome text, telefone text, celula_id uuid, celula text, situacao text)
language sql stable security definer set search_path = public as $$
  with gente as (
    select v.pessoa_id from vinculos v where v.igreja_id = any (p_igrejas) and v.status <> 'visitante'
    union select cp.pessoa_id from celula_participantes cp where cp.celula_id = any (p_celulas) and cp.ate is null
    union select i.pessoa_id from inscricoes i join eventos e on e.id = i.evento_id
      where e.id = p_evento and i.status <> 'cancelada' and coalesce(i.igreja_origem_id, e.igreja_id) = any (p_igrejas)
  )
  select p.id, p.nome, p.telefone, c.id, c.nome,
         case when i.status = 'confirmada' then 'comprou' when i.status = 'pendente' then 'falta_pagar' else 'nao' end
  from gente g join pessoas p on p.id = g.pessoa_id
  left join celula_participantes cp on cp.pessoa_id = p.id and cp.ate is null
  left join celulas c on c.id = cp.celula_id
  left join lateral (select x.status from inscricoes x where x.evento_id = p_evento and x.pessoa_id = p.id and x.status <> 'cancelada'
                     order by x.status = 'confirmada' desc limit 1) i on true
  order by p.nome, p.id
$$;

do $$
declare f text;
begin
  foreach f in array array['rede_de(uuid)', 'nome_da_celula(uuid, integer)', 'celula_nome_pela_rede()', 'rede_renomeia_celulas()',
    'numerar_rede(uuid)', 'lotes_do_evento(uuid)', 'compras_do_evento(uuid, uuid[], uuid[])']
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
