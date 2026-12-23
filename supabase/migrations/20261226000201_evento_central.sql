-- =====================================================================
-- Eventos de criação livre (cada um com cor, ícone e alcance próprios),
-- tarefas e equipe. Programação, informações e comunicados do evento:
-- 20261226000101_app_membros.sql.
-- =====================================================================

alter table eventos
  add column cor           text check (cor ~ '^#[0-9a-f]{6}$'),       -- null = cor padrão do tema
  add column icone         text,                                      -- chaves em src/lib/evento-visual.ts
  add column alcance       text not null default 'igreja' check (alcance in ('igreja', 'organizacao')), -- organizacao = todas as igrejas
  add column tem_inscricao boolean not null default true;             -- false = só divulga (sem ingresso, balcão nem check-in)

-- O que falta fazer, no evento ou no ministério
create table tarefas (
  id              uuid primary key default gen_random_uuid(),
  evento_id       uuid references eventos(id) on delete cascade,
  ministerio_id   uuid references ministerios(id) on delete cascade,
  titulo          text not null check (length(titulo) between 2 and 200),
  prazo           date,
  responsavel_id  uuid references pessoas(id) on delete set null,
  feita_em        timestamptz,
  feita_por       uuid references pessoas(id) on delete set null,
  created_at      timestamptz not null default now(),
  check (num_nonnulls(evento_id, ministerio_id) = 1)
);
create index tarefas_evento_idx on tarefas (evento_id) where evento_id is not null;
create index tarefas_ministerio_idx on tarefas (ministerio_id) where ministerio_id is not null;
create index tarefas_abertas_idx on tarefas (prazo) where feita_em is null;

-- Quem responde por cada parte do evento. É contato interno: não dá permissão nenhuma.
create table evento_equipe (
  evento_id   uuid not null references eventos(id) on delete cascade,
  pessoa_id   uuid not null references pessoas(id) on delete cascade,
  papel       text not null check (length(papel) between 2 and 60),
  created_at  timestamptz not null default now(),
  primary key (evento_id, pessoa_id)
);

alter table tarefas enable row level security;
alter table evento_equipe enable row level security;
create policy tarefas_ver on tarefas for select using (
  responsavel_id = minha_pessoa_id()
  or (evento_id is not null and tem_permissao(evento_igreja(evento_id), '{eventos.ver,eventos.editar}'))
  or (ministerio_id is not null and lidera_ministerio(minha_pessoa_id(), ministerio_id))
);
create policy evento_equipe_ver on evento_equipe for select using (
  pessoa_id = minha_pessoa_id() or tem_permissao(evento_igreja(evento_id), '{eventos.ver,eventos.editar}')
);

-- Evento que acontece todo ano: copia a estrutura (tipos, lotes, preços, ônibus, quartos,
-- programação, informações, tarefas e equipe) pra nova data, em rascunho. Inscrição não vai.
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
                       exige_autorizacao_menor, idade_maioridade, tem_onibus, tem_hospedagem, cor, icone, alcance, tem_inscricao)
  values (o.igreja_id, p_slug, p_nome, o.descricao, o.local, p_inicio, o.fim + v_desloca, 'rascunho', o.capa_url, o.max_parcelas,
          o.exige_autorizacao_menor, o.idade_maioridade, o.tem_onibus, o.tem_hospedagem, o.cor, o.icone, o.alcance, o.tem_inscricao)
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
  insert into quartos (evento_id, nome, capacidade, sexo, observacao, bloco, ordem, reservado_equipe)
  select v_novo, nome, capacidade, sexo, observacao, bloco, ordem, reservado_equipe from quartos where evento_id = p_evento;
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
revoke execute on function repetir_evento(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function repetir_evento(uuid, text, text, timestamptz) to service_role;

-- O Supabase deste projeto não dá grant automático pro service_role
grant all on tarefas, evento_equipe to service_role;
