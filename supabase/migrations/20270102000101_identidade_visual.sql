-- =====================================================================
-- Identidade visual: cor e imagem de quem tem tema próprio, que são os
-- eventos (já tinham cor e capa_url), as redes e as escolas. Ministério
-- não tem identidade e fica neutro no app.
-- =====================================================================

-- A célula usa a identidade da rede, que é a estrutura do topo (sem pai).
alter table estruturas add column cor text check (cor ~ '^#[0-9a-f]{6}$'), add column capa_url text;
alter table escolas    add column cor text check (cor ~ '^#[0-9a-f]{6}$'), add column capa_url text;

comment on column eventos.capa_url is 'Arte do evento, já com o nome escrito: o app não repete o nome por cima.';

-- As cores antigas dos eventos eram apagadas. Cada uma vira a viva mais próxima.
update eventos e set cor = c.nova
  from (values ('#b0440b', '#ff3307'), ('#b3261e', '#e8001f'), ('#a02a45', '#f5006a'), ('#8a2b6b', '#b8009c'), ('#5b3a9b', '#5b12e8'),
               ('#2d4fa8', '#0a3cff'), ('#0b6a78', '#00a58e'), ('#1f6b4a', '#00a838'), ('#7c5a00', '#008cff'), ('#33383a', '#0b0b0c'),
               ('#c2410c', '#ff3307'), ('#0f766e', '#00a58e'), ('#4338ca', '#0a3cff')) c(antiga, nova)
 where e.cor = c.antiga;

-- Cores oficiais já confirmadas. As outras entram pelo painel.
update estruturas set cor = '#ff6a00' where pai_id is null and nome ~* '^(rede )?continuadores$';
update escolas    set cor = '#ffc400' where nome = 'Escola de Células'; -- amarelo com azul

-- Confirmação de presença no encontro da célula, pelo próprio integrante.
create table encontro_confirmacoes (
  encontro_id uuid not null references encontros(id) on delete cascade,
  pessoa_id   uuid not null references pessoas(id) on delete cascade,
  vai         boolean not null,
  updated_at  timestamptz not null default now(),
  primary key (encontro_id, pessoa_id)
);
create index encontro_confirmacoes_pessoa_idx on encontro_confirmacoes (pessoa_id);
alter table encontro_confirmacoes enable row level security;
grant select, insert, update, delete on encontro_confirmacoes to service_role;

-- Pasta pública das imagens. Só o servidor grava (service role).
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('identidade', 'identidade', true, 2097152, '{image/webp,image/jpeg,image/png}')
    on conflict (id) do nothing;
  end if;
end $$;
