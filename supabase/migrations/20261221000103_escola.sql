-- =====================================================================
-- Escola de células: trilha (níveis) > turmas > aulas, matrícula,
-- chamada e aprovação por frequência mínima.
-- Hoje o único custo é o livro de cada nível (Escola 1 e 2, ~1 ano cada),
-- comprado fora do app. pedido_id fica para quando passar pela Asaas/loja.
-- =====================================================================

create type status_matricula as enum ('pendente', 'ativa', 'aprovada', 'reprovada', 'desistente');

create table escola_niveis (
  id                uuid primary key default gen_random_uuid(),
  igreja_id         uuid not null references igrejas(id),
  nome              text not null,           -- "Nível 1 - Fundamentos"
  ordem             smallint not null,
  total_aulas       smallint not null check (total_aulas > 0),
  frequencia_min    smallint not null default 75 check (frequencia_min between 0 and 100), -- %
  pre_requisito_id  uuid references escola_niveis(id),
  livro           text,                    -- material do nível
  ativo             boolean not null default true,
  unique (igreja_id, ordem)
);

create table escola_turmas (
  id              uuid primary key default gen_random_uuid(),
  nivel_id        uuid not null references escola_niveis(id),
  igreja_id       uuid not null references igrejas(id),
  nome            text not null,             -- "Turma 2027.1 - terça"
  professor_id    uuid references pessoas(id),
  coordenador_id  uuid references pessoas(id),
  inicio          date not null,
  dia_semana      smallint check (dia_semana between 0 and 6),
  horario         time,
  local           text,
  online          boolean not null default false,
  vagas           integer check (vagas is null or vagas > 0),
  valor_centavos  integer not null default 0 check (valor_centavos >= 0),
  encerrada       boolean not null default false,
  created_at      timestamptz not null default now()
);

-- Professores que ajudam a turma ao longo do ano (além do titular)
create table escola_turma_professores (
  turma_id   uuid not null references escola_turmas(id) on delete cascade,
  pessoa_id  uuid not null references pessoas(id) on delete cascade,
  primary key (turma_id, pessoa_id)
);

create table escola_matriculas (
  id          uuid primary key default gen_random_uuid(),
  turma_id    uuid not null references escola_turmas(id) on delete cascade,
  pessoa_id   uuid not null references pessoas(id) on delete cascade,
  status      status_matricula not null default 'ativa',
  pedido_id   uuid references pedidos(id),   -- quando a turma é paga
  created_at  timestamptz not null default now(),
  unique (turma_id, pessoa_id)
);

create table escola_aulas (
  id        uuid primary key default gen_random_uuid(),
  turma_id  uuid not null references escola_turmas(id) on delete cascade,
  numero    smallint not null,
  inicio    timestamptz not null,
  tema      text,
  unique (turma_id, numero)
);

create table escola_presencas (
  aula_id       uuid not null references escola_aulas(id) on delete cascade,
  matricula_id  uuid not null references escola_matriculas(id) on delete cascade,
  presente      boolean not null,
  registrado_em timestamptz not null default now(),
  primary key (aula_id, matricula_id)
);

create or replace function ensina_turma(p_turma uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from escola_turmas t where t.id = p_turma
                 and (t.professor_id = minha_pessoa_id() or t.coordenador_id = minha_pessoa_id()
                      or tem_papel(t.igreja_id, '{secretaria}')
                      or exists (select 1 from escola_turma_professores tp
                                 where tp.turma_id = t.id and tp.pessoa_id = minha_pessoa_id())))
$$;

-- Frequência da matrícula e situação calculada
create or replace view escola_boletim with (security_invoker = true) as
select m.id as matricula_id, m.turma_id, m.pessoa_id, m.status, n.total_aulas, n.frequencia_min,
       count(p.*) filter (where p.presente) as presencas,
       count(p.*) filter (where not p.presente) as faltas,
       round(100.0 * count(p.*) filter (where p.presente) / n.total_aulas, 1) as frequencia_pct
from escola_matriculas m
join escola_turmas t on t.id = m.turma_id
join escola_niveis n on n.id = t.nivel_id
left join escola_presencas p on p.matricula_id = m.id
group by m.id, n.total_aulas, n.frequencia_min;

-- Fecha a turma: aprova/reprova pela frequência mínima
create or replace function encerrar_turma(p_turma uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not ensina_turma(p_turma) and auth.role() <> 'service_role' then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  update escola_matriculas m set status =
    case when b.frequencia_pct >= b.frequencia_min then 'aprovada'::status_matricula else 'reprovada' end
  from escola_boletim b
  where b.matricula_id = m.id and m.turma_id = p_turma and m.status = 'ativa';
  update escola_turmas set encerrada = true where id = p_turma;
end $$;

alter table escola_niveis enable row level security;
alter table escola_turmas enable row level security;
alter table escola_matriculas enable row level security;
alter table escola_turma_professores enable row level security;
create policy turma_prof_leitura on escola_turma_professores for select using (true);
create policy turma_prof_admin on escola_turma_professores for all using (
  exists (select 1 from escola_turmas t where t.id = turma_id and tem_papel(t.igreja_id, '{secretaria}'))
) with check (exists (select 1 from escola_turmas t where t.id = turma_id and tem_papel(t.igreja_id, '{secretaria}')));
alter table escola_aulas enable row level security;
alter table escola_presencas enable row level security;

create policy niveis_leitura on escola_niveis for select using (ativo);
create policy niveis_admin on escola_niveis for all using (tem_papel(igreja_id, '{secretaria}'))
  with check (tem_papel(igreja_id, '{secretaria}'));
create policy turmas_leitura on escola_turmas for select using (true);
create policy turmas_admin on escola_turmas for all using (tem_papel(igreja_id, '{secretaria}'))
  with check (tem_papel(igreja_id, '{secretaria}'));
create policy matriculas_leitura on escola_matriculas for select using (
  pessoa_id = minha_pessoa_id() or ensina_turma(turma_id)
);
create policy matriculas_escrita on escola_matriculas for all using (ensina_turma(turma_id))
  with check (ensina_turma(turma_id));
create policy aulas_leitura on escola_aulas for select using (true);
create policy aulas_escrita on escola_aulas for all using (ensina_turma(turma_id))
  with check (ensina_turma(turma_id));
create policy presencas_aula_leitura on escola_presencas for select using (
  exists (select 1 from escola_matriculas m where m.id = matricula_id
          and (m.pessoa_id = minha_pessoa_id() or ensina_turma(m.turma_id)))
);
create policy presencas_aula_escrita on escola_presencas for all using (
  exists (select 1 from escola_aulas a where a.id = aula_id and ensina_turma(a.turma_id))
) with check (
  exists (select 1 from escola_aulas a where a.id = aula_id and ensina_turma(a.turma_id))
);
