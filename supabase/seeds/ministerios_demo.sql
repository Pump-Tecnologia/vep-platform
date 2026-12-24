-- =====================================================================
-- DADOS FICTÍCIOS dos ministérios (Louvor, Mídia e Recepção de exemplo).
-- Tudo de teste é identificável:
--   - pessoas com id 'de300000-0000-4000-8000-…' e sobrenome "Teste"
--   - músicas com tag 'demo'
--   - ministério Recepção com descrição "EXEMPLO FICTÍCIO"
-- Datas relativas a hoje (escala sempre "fresca"). Idempotente: pode rodar
-- de novo. Para apagar: supabase/scripts/limpar_demo_ministerios.sql
-- =====================================================================
do $$
declare
  v_igreja uuid := (select id from igrejas where slug = 'vida-e-paz-sede');
  v_louvor uuid;
  v_midia uuid;
  v_recep uuid;
  r record;
  n integer := 0;
  v_cid uuid;
  v_alvo uuid;
  v_culto uuid;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if v_igreja is null then
    raise notice 'Igreja vida-e-paz-sede não encontrada; demo de ministérios não aplicado.';
    return;
  end if;

  v_louvor := criar_ministerio_louvor(v_igreja);
  v_midia := criar_ministerio_midia(v_igreja);

  -- Recepção: exemplo de ministério sem repertório, só as 5 peças comuns
  insert into ministerios (igreja_id, nome, slug, cor, descricao)
  values (v_igreja, 'Recepção', 'recepcao', '#f59e0b', 'EXEMPLO FICTÍCIO: mostra a estrutura modelo para outros ministérios.')
  on conflict (igreja_id, slug) do update set descricao = excluded.descricao
  returning id into v_recep;
  insert into ministerio_funcoes (ministerio_id, nome, ordem, vagas_padrao) values
    (v_recep, 'Porta principal', 1, 2), (v_recep, 'Boas-vindas a visitantes', 2, 1), (v_recep, 'Estacionamento', 3, 1)
  on conflict (ministerio_id, nome) do nothing;
  insert into agenda_modelos (ministerio_id, tipo, titulo, dia_semana, horario, duracao_min)
  select v_recep, 'culto', t, d, '19:00', 150 from (values ('Culto de domingo', 0), ('Culto de quinta', 4)) v(t, d)
  where not exists (select 1 from agenda_modelos where ministerio_id = v_recep);

  -- Pessoas fictícias: (nº, nome, ministério, função no ministério, funções separadas por |)
  for r in
    select * from (values
      (1,  'Rafael Teste',   'louvor', 'lider',    'Ministro|Violão'),
      (2,  'Priscila Teste', 'louvor', 'auxiliar', 'Back vocal'),
      (3,  'Ana Teste',      'louvor', 'membro',   'Ministro|Back vocal'),
      (4,  'Bruno Teste',    'louvor', 'membro',   'Ministro'),
      (5,  'Carla Teste',    'louvor', 'membro',   'Back vocal'),
      (6,  'Duda Teste',     'louvor', 'membro',   'Back vocal'),
      (7,  'Elias Teste',    'louvor', 'membro',   'Back vocal'),
      (8,  'Gabriel Teste',  'louvor', 'membro',   'Violão|Guitarra'),
      (9,  'Hugo Teste',     'louvor', 'membro',   'Guitarra'),
      (10, 'Iago Teste',     'louvor', 'membro',   'Baixo'),
      (11, 'Júlia Teste',    'louvor', 'membro',   'Teclado'),
      (12, 'Kaio Teste',     'louvor', 'membro',   'Bateria'),
      (13, 'Lucas Teste',    'louvor', 'membro',   'Bateria|Baixo'),
      (14, 'Léo Teste',      'louvor', 'membro',   'Som'),
      (15, 'Marcos Teste',   'louvor', 'membro',   'Som'),
      (16, 'Mel Teste',      'midia',  'lider',    'Projeção'),
      (17, 'Nina Teste',     'midia',  'membro',   'Projeção'),
      (8,  'Gabriel Teste',  'midia',  'membro',   'Projeção'),   -- está em 2 ministérios
      (18, 'Olívia Teste',   'recepcao', 'lider',  'Porta principal|Boas-vindas a visitantes'),
      (19, 'Paulo Teste',    'recepcao', 'membro', 'Porta principal|Estacionamento'),
      (20, 'Quésia Teste',   'recepcao', 'membro', 'Porta principal|Boas-vindas a visitantes'),
      (21, 'Renato Teste',   'recepcao', 'membro', 'Estacionamento|Porta principal'),
      (5,  'Carla Teste',    'recepcao', 'membro', 'Boas-vindas a visitantes') -- louvor + recepção
    ) v(num, nome, slug, funcao, funcoes)
  loop
    insert into pessoas (id, nome, telefone, data_nascimento)
    values (('de300000-0000-4000-8000-' || lpad(r.num::text, 12, '0'))::uuid, r.nome,
            '009900000' || lpad(r.num::text, 2, '0'), date '1995-01-01' + (r.num * 37))
    on conflict (id) do nothing;
    insert into vinculos (pessoa_id, igreja_id, status)
    values (('de300000-0000-4000-8000-' || lpad(r.num::text, 12, '0'))::uuid, v_igreja, 'membro')
    on conflict do nothing;
    insert into ministerio_membros (ministerio_id, pessoa_id, funcao, status)
    select m.id, ('de300000-0000-4000-8000-' || lpad(r.num::text, 12, '0'))::uuid, r.funcao::funcao_ministerio, 'ativo'
    from ministerios m where m.igreja_id = v_igreja and m.slug = r.slug
    on conflict (ministerio_id, pessoa_id) do update set funcao = excluded.funcao, status = 'ativo';
    insert into membro_funcoes (ministerio_id, pessoa_id, funcao_id, principal)
    select f.ministerio_id, ('de300000-0000-4000-8000-' || lpad(r.num::text, 12, '0'))::uuid, f.id, f.nome = split_part(r.funcoes, '|', 1)
    from ministerio_funcoes f join ministerios m on m.id = f.ministerio_id
    where m.igreja_id = v_igreja and m.slug = r.slug and f.nome = any (string_to_array(r.funcoes, '|'))
    on conflict do nothing;
  end loop;

  -- Indisponibilidades de exemplo
  insert into indisponibilidades (pessoa_id, de, ate, motivo)
  select 'de300000-0000-4000-8000-000000000006', v_hoje + 8, v_hoje + 15, 'Viagem (teste)'
  where not exists (select 1 from indisponibilidades where pessoa_id = 'de300000-0000-4000-8000-000000000006');
  insert into indisponibilidades (pessoa_id, ministerio_id, de, ate, motivo)
  select 'de300000-0000-4000-8000-000000000012', v_louvor, v_hoje + 3, v_hoje + 3, 'Plantão (teste)'
  where not exists (select 1 from indisponibilidades where pessoa_id = 'de300000-0000-4000-8000-000000000012');

  -- Banco de músicas (tag demo)
  insert into musicas (ministerio_id, titulo, artista, tom_original, bpm, link_cifra, link_video, tags)
  select v_louvor, t, a, k, b, 'https://www.cifraclub.com.br/', 'https://www.youtube.com/', array['demo', tg]
  from (values
    ('Bondade de Deus',        'Isaias Saad',     'G',  68,  'adoração'),
    ('Ousado Amor',            'Isaias Saad',     'C',  72,  'adoração'),
    ('Lugar Secreto',          'Gabriela Rocha',  'D',  70,  'adoração'),
    ('Aquieta Minh''alma',     'Ministério Zoe',  'A',  66,  'adoração'),
    ('Grande é o Senhor',      'Adhemar de Campos','E', 120, 'celebração'),
    ('Raridade',               'Anderson Freire', 'Bb', 74,  'adoração'),
    ('Deus de Promessas',      'Davi Sacer',      'G',  76,  'celebração'),
    ('Me Atraiu',              'Gabriela Rocha',  'E',  68,  'adoração'),
    ('Tua Graça Me Basta',     'Toque no Altar',  'D',  80,  'adoração'),
    ('Oceanos',                'Hillsong',        'Bm', 64,  'adoração'),
    ('Atos 2',                 'Gabriela Rocha',  'A',  128, 'celebração'),
    ('Ninguém Explica Deus',   'Preto no Branco', 'C',  82,  'celebração')
  ) v(t, a, k, b, tg)
  where not exists (select 1 from musicas m where m.ministerio_id = v_louvor and m.titulo = v.t);
  insert into musica_tons (musica_id, pessoa_id, tom)
  select mu.id, 'de300000-0000-4000-8000-000000000003', case mu.tom_original when 'G' then 'A' when 'C' then 'D' else mu.tom_original end
  from musicas mu where mu.ministerio_id = v_louvor and 'demo' = any (mu.tags)
  on conflict do nothing;

  -- Agenda e escalas: 4 semanas sugeridas, as 2 primeiras publicadas.
  -- Ordem Louvor > Mídia > Recepção para mostrar o bloqueio de conflito do Gabriel e da Carla.
  perform gerar_compromissos(45);
  for r in
    select c.id, c.inicio, m.slug from compromissos c join ministerios m on m.id = c.ministerio_id
    where m.igreja_id = v_igreja and c.tipo = 'culto' and c.escala_status = 'rascunho' and not c.cancelado
      and c.inicio between now() and now() + interval '28 days'
    order by (c.inicio at time zone 'America/Sao_Paulo')::date, case m.slug when 'louvor' then 0 when 'midia' then 1 else 2 end
  loop
    perform sugerir_escala(r.id);
    if r.inicio < now() + interval '14 days' then
      update compromissos set escala_status = 'publicada', escala_publicada_em = now() where id = r.id;
    end if;
  end loop;

  -- Respostas: a maioria confirma, uma recusa, o resto pendente
  update escalas e set status = 'confirmado', respondida_em = now()
  from compromissos c where c.id = e.compromisso_id and c.escala_status = 'publicada' and e.status = 'pendente'
    and e.pessoa_id::text like 'de300000-%' and (hashtext(e.id::text) % 3) <> 0;
  update escalas e set status = 'recusado', respondida_em = now(), motivo_recusa = 'Compromisso de trabalho (teste)'
  where e.id = (select e2.id from escalas e2 join compromissos c on c.id = e2.compromisso_id
                where c.escala_status = 'publicada' and e2.status = 'pendente' and e2.pessoa_id::text like 'de300000-%'
                order by c.inicio desc limit 1);

  -- Repertório dos 2 próximos cultos do Louvor: 1º aprovado, 2º enviado pelo ministro
  for r in
    select c.id, row_number() over (order by c.inicio) as k,
           (select e.pessoa_id from escalas e join ministerio_funcoes f on f.id = e.funcao_id
             where e.compromisso_id = c.id and f.nome = 'Ministro' limit 1) as ministro
    from compromissos c
    where c.ministerio_id = v_louvor and c.tipo = 'culto' and c.escala_status = 'publicada' and c.inicio > now()
    order by c.inicio limit 2
  loop
    if not exists (select 1 from repertorio_itens where compromisso_id = r.id) then
      insert into repertorio_itens (compromisso_id, musica_id, ordem, tom, ministro_id)
      select r.id, mu.id, row_number() over (order by random()), mu.tom_original, r.ministro
      from (select * from musicas where ministerio_id = v_louvor and 'demo' = any (tags) order by random() limit 5) mu;
    end if;
    update compromissos set
      repertorio_status = case when r.k = 1 then 'aprovado' else 'enviado' end::status_repertorio,
      repertorio_enviado_em = now(),
      repertorio_aprovado_em = case when r.k = 1 then now() end
    where id = r.id;
  end loop;

  -- Ensaio avulso na próxima terça, valendo pro culto seguinte
  select c.id into v_alvo from compromissos c
   where c.ministerio_id = v_louvor and c.tipo = 'culto' and c.inicio > ((v_hoje + ((9 - extract(dow from v_hoje)::int) % 7)) + time '20:00') at time zone 'America/Sao_Paulo'
   order by c.inicio limit 1;
  if not exists (select 1 from compromissos where ministerio_id = v_louvor and tipo = 'ensaio' and inicio > now()) then
    insert into compromissos (ministerio_id, tipo, titulo, inicio, fim, local, ensaio_para_id)
    values (v_louvor, 'ensaio', 'Ensaio (teste)',
            ((v_hoje + ((9 - extract(dow from v_hoje)::int) % 7)) + time '19:30') at time zone 'America/Sao_Paulo',
            ((v_hoje + ((9 - extract(dow from v_hoje)::int) % 7)) + time '21:30') at time zone 'America/Sao_Paulo',
            'Templo', v_alvo);
  end if;

  -- Culto único: paleta, roupa e ordem do próximo culto, com nota pra cada equipe
  select c.culto_id into v_culto from compromissos c
   where c.ministerio_id = v_louvor and c.tipo = 'culto' and c.inicio > now() and not c.cancelado order by c.inicio limit 1;
  if v_culto is not null and not exists (select 1 from culto_itens where culto_id = v_culto) then
    update cultos set paleta = '{#111111,#FFFFFF,#E4572E}', roupa = 'Preto e branco, com um detalhe em laranja (teste)' where id = v_culto;
    insert into culto_itens (culto_id, ordem, titulo, duracao_min, conduz) values
      (v_culto, 1, 'Abertura', 5, 'Recepção (teste)'), (v_culto, 2, 'Louvor', 25, 'Louvor (teste)'),
      (v_culto, 3, 'Avisos', 5, 'Mídia (teste)'), (v_culto, 4, 'Palavra', 40, 'Pastor (teste)'), (v_culto, 5, 'Oração final', 10, 'Pastor (teste)');
    insert into culto_notas (item_id, ministerio_id, texto)
    select i.id, m.id, n.t from (values (2, 'midia', 'Fundo escuro nas letras'), (4, 'louvor', 'Teclado sobe no fim, bem baixo'), (5, 'louvor', 'Todos de volta ao palco')) n(o, s, t)
    join culto_itens i on i.culto_id = v_culto and i.ordem = n.o join ministerios m on m.igreja_id = v_igreja and m.slug = n.s;
  end if;

  -- Compasso pra todas e uma cifra inventada, pra testar a troca de tom
  update musicas set compasso = '4/4' where ministerio_id = v_louvor and 'demo' = any (tags) and compasso is null;
  insert into musicas (ministerio_id, titulo, artista, tom_original, bpm, compasso, cifra, letra, mapa, tags)
  select v_louvor, 'Canção de Teste', 'Exemplo', 'G', 74, '6/8',
    E'[Intro] G  D/F#  Em7  C9\n\nG              D/F#\nEsta linha é só um teste\nEm7            C9\nPra ver o tom mudar',
    E'Esta linha é só um teste\nPra ver o tom mudar', '{Intro,Verso,Refrão,Verso,Refrão,Ponte,Refrão}', array['demo']
  where not exists (select 1 from musicas where ministerio_id = v_louvor and titulo = 'Canção de Teste');
end $$;
