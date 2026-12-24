-- =====================================================================
-- DADOS FICTÍCIOS dos eventos e das tarefas: Fire 2027 e Conferência
-- Profética 2027 (datas, local e valores inventados), mais programação,
-- informações, tarefas e equipe do Power Camp e tarefas do Louvor.
-- Pode rodar mais de uma vez: só cria o que falta e pula o que não achar.
-- Ids começam com f1c7e7e7. Apagar: remover-dados-ficticios.sql.
-- =====================================================================
do $$
declare
  v_igreja uuid;
  v_pc     uuid;
  v_louvor uuid;
  v_fire   uuid := 'f1c7e7e7-0001-4000-8000-000000000001';
  v_conf   uuid := 'f1c7e7e7-0001-4000-8000-000000000002';
  v_dia    date;
begin
  select id into v_igreja from igrejas where slug = 'vida-e-paz-sede';
  if v_igreja is null then return; end if;

  -- ---------------------------------------------------------------- Fire: congresso anual, todas as igrejas
  if not exists (select 1 from eventos where slug = 'fire-2027') then
    insert into eventos (id, igreja_id, slug, nome, descricao, local, inicio, fim, status, max_parcelas, idade_maioridade,
                         exige_autorizacao_menor, tem_onibus, tem_hospedagem, cor, icone, alcance)
    values (v_fire, v_igreja, 'fire-2027', 'Fire 2027', '[DADOS FICTÍCIOS] Congresso anual que reúne todas as igrejas.', 'Local a definir',
            '2027-07-22 19:00-03', '2027-07-25 21:00-03', 'rascunho', 6, 18, true, true, false, '#ff3307', 'fogo', 'organizacao');
    insert into tipos_ingresso (id, evento_id, nome, idade_min, idade_max, ordem) values
      ('f1c7e7e7-0002-4000-8000-000000000001', v_fire, 'Congressista', 12, null, 0),
      ('f1c7e7e7-0002-4000-8000-000000000002', v_fire, 'Fire Kids', 4, 11, 1);
    insert into lotes (id, evento_id, nome, ordem, inicio, fim, vagas) values
      ('f1c7e7e7-0003-4000-8000-000000000001', v_fire, '1º lote', 1, '2027-03-01 00:00-03', '2027-05-01 00:00-03', 500),
      ('f1c7e7e7-0003-4000-8000-000000000002', v_fire, '2º lote', 2, '2027-05-01 00:00-03', '2027-07-20 00:00-03', 700);
    insert into precos (lote_id, tipo_ingresso_id, valor_centavos) values
      ('f1c7e7e7-0003-4000-8000-000000000001', 'f1c7e7e7-0002-4000-8000-000000000001', 9000),
      ('f1c7e7e7-0003-4000-8000-000000000001', 'f1c7e7e7-0002-4000-8000-000000000002', 4500),
      ('f1c7e7e7-0003-4000-8000-000000000002', 'f1c7e7e7-0002-4000-8000-000000000001', 12000),
      ('f1c7e7e7-0003-4000-8000-000000000002', 'f1c7e7e7-0002-4000-8000-000000000002', 6000);
    insert into tarefas (evento_id, titulo, prazo) values
      (v_fire, 'Fechar o local', '2027-01-29'),
      (v_fire, 'Convidar os preletores', '2027-02-26'),
      (v_fire, 'Avisar os pastores das filiais', '2027-02-28');
    insert into evento_programacao (evento_id, inicio, fim, titulo, tipo) values
      (v_fire, '2027-07-22 19:00-03', '2027-07-22 22:00-03', 'Abertura', 'programacao'),
      (v_fire, '2027-07-23 09:00-03', '2027-07-23 12:00-03', 'Oficinas', 'programacao'),
      (v_fire, '2027-07-23 19:00-03', '2027-07-23 22:00-03', 'Noite de avivamento', 'programacao');
  end if;

  -- ---------------------------------------------------------------- Conferência Profética: retiro entre setembro e outubro
  if not exists (select 1 from eventos where slug = 'conferencia-profetica-2027') then
    insert into eventos (id, igreja_id, slug, nome, descricao, local, inicio, fim, status, max_parcelas, idade_maioridade,
                         exige_autorizacao_menor, tem_onibus, tem_hospedagem, cor, icone, alcance)
    values (v_conf, v_igreja, 'conferencia-profetica-2027', 'Conferência Profética 2027', '[DADOS FICTÍCIOS] Retiro da Conferência Profética.', 'Local a definir',
            '2027-09-24 18:00-03', '2027-09-26 16:00-03', 'rascunho', 6, 18, true, true, true, '#00a58e', 'pomba', 'igreja');
    insert into tipos_ingresso (id, evento_id, nome, idade_min, idade_max, ordem) values
      ('f1c7e7e7-0002-4000-8000-000000000003', v_conf, 'Participante', 12, null, 0);
    insert into lotes (id, evento_id, nome, ordem, inicio, fim, vagas) values
      ('f1c7e7e7-0003-4000-8000-000000000003', v_conf, '1º lote', 1, '2027-06-01 00:00-03', '2027-08-01 00:00-03', 120),
      ('f1c7e7e7-0003-4000-8000-000000000004', v_conf, '2º lote', 2, '2027-08-01 00:00-03', '2027-09-20 00:00-03', 80);
    insert into precos (lote_id, tipo_ingresso_id, valor_centavos) values
      ('f1c7e7e7-0003-4000-8000-000000000003', 'f1c7e7e7-0002-4000-8000-000000000003', 28000),
      ('f1c7e7e7-0003-4000-8000-000000000004', 'f1c7e7e7-0002-4000-8000-000000000003', 32000);
    insert into tarefas (evento_id, titulo, prazo) values (v_conf, 'Escolher a data com o pastor', '2027-03-31');
  end if;

  -- ---------------------------------------------------------------- Power Camp
  select id into v_pc from eventos where slug = 'power-camp-2027' and descricao like '%FICTÍCIOS%';
  if v_pc is not null then
    update eventos set cor = coalesce(cor, '#0a3cff'), icone = coalesce(icone, 'montanha') where id = v_pc;
    update lotes set vagas = 50 where evento_id = v_pc and nome = '3º lote' and vagas is null;

    if not exists (select 1 from evento_programacao where evento_id = v_pc) then
      insert into evento_programacao (id, evento_id, inicio, fim, titulo, local, conduz, tipo, so_equipe)
      select ('f1c7e7e7-0004-4000-8000-' || lpad(row_number() over (order by ini)::text, 12, '0'))::uuid, v_pc, ini::timestamptz, ate::timestamptz, tit, loc, con, tip, eq
        from (values
          ('2027-02-06 04:30-03', '2027-02-06 05:00-03', 'Equipe chega na sede', 'Sede', null, 'programacao', true),
          ('2027-02-06 06:00-03', '2027-02-06 08:00-03', 'Saída dos ônibus', 'Sede', null, 'transporte', false),
          ('2027-02-06 09:00-03', '2027-02-06 11:00-03', 'Chegada e quartos', 'Recepção', null, 'programacao', false),
          ('2027-02-06 12:00-03', '2027-02-06 13:30-03', 'Almoço', 'Refeitório', null, 'refeicao', false),
          ('2027-02-06 15:00-03', '2027-02-06 17:30-03', 'Jogos entre equipes', 'Campo', null, 'programacao', false),
          ('2027-02-06 18:00-03', '2027-02-06 19:15-03', 'Jantar', 'Refeitório', null, 'refeicao', false),
          ('2027-02-06 19:30-03', '2027-02-06 22:00-03', 'Culto de abertura', 'Tenda principal', 'Louvor da sede', 'programacao', false),
          ('2027-02-07 07:30-03', '2027-02-07 08:30-03', 'Café da manhã', 'Refeitório', null, 'refeicao', false),
          ('2027-02-07 09:00-03', '2027-02-07 11:30-03', 'Palavra e grupos', 'Tenda principal', null, 'programacao', false),
          ('2027-02-07 12:00-03', '2027-02-07 13:30-03', 'Almoço', 'Refeitório', null, 'refeicao', false),
          ('2027-02-07 15:00-03', '2027-02-07 17:30-03', 'Piscina livre', 'Piscina', null, 'programacao', false),
          ('2027-02-07 18:00-03', '2027-02-07 19:15-03', 'Jantar', 'Refeitório', null, 'refeicao', false),
          ('2027-02-07 19:30-03', '2027-02-07 22:30-03', 'Culto da noite', 'Tenda principal', null, 'programacao', false),
          ('2027-02-08 07:30-03', '2027-02-08 08:30-03', 'Café da manhã', 'Refeitório', null, 'refeicao', false),
          ('2027-02-08 09:00-03', '2027-02-08 11:30-03', 'Oficinas', 'Salas 1 a 4', null, 'programacao', false),
          ('2027-02-08 12:00-03', '2027-02-08 13:30-03', 'Almoço', 'Refeitório', null, 'refeicao', false),
          ('2027-02-08 19:30-03', '2027-02-08 23:00-03', 'Noite da fogueira', 'Campo', null, 'programacao', false),
          ('2027-02-09 07:30-03', '2027-02-09 08:30-03', 'Café da manhã', 'Refeitório', null, 'refeicao', false),
          ('2027-02-09 09:00-03', '2027-02-09 11:30-03', 'Culto de encerramento', 'Tenda principal', null, 'programacao', false),
          ('2027-02-09 15:00-03', '2027-02-09 18:00-03', 'Volta pra casa', 'Estacionamento', null, 'transporte', false)
        ) as x(ini, ate, tit, loc, con, tip, eq);
    end if;

    if not exists (select 1 from evento_informacoes where evento_id = v_pc) then
      insert into evento_informacoes (id, evento_id, tipo, titulo, texto, telefone, ordem) values
        ('f1c7e7e7-0005-4000-8000-000000000001', v_pc, 'levar', 'Roupa de cama e travesseiro', null, null, 1),
        ('f1c7e7e7-0005-4000-8000-000000000002', v_pc, 'levar', 'Toalha e produtos de higiene', null, null, 2),
        ('f1c7e7e7-0005-4000-8000-000000000003', v_pc, 'levar', 'Bíblia, caderno e caneta', null, null, 3),
        ('f1c7e7e7-0005-4000-8000-000000000004', v_pc, 'levar', 'Documento com foto', null, null, 4),
        ('f1c7e7e7-0005-4000-8000-000000000005', v_pc, 'regra', 'Silêncio nos quartos depois das 23h30', null, null, 1),
        ('f1c7e7e7-0005-4000-8000-000000000006', v_pc, 'regra', 'Menor só sai com o responsável', null, null, 2),
        ('f1c7e7e7-0005-4000-8000-000000000007', v_pc, 'contato', 'Secretaria do evento', null, '00999990001', 1),
        ('f1c7e7e7-0005-4000-8000-000000000008', v_pc, 'contato', 'Enfermaria', null, '00999990002', 2);
    end if;

    if not exists (select 1 from evento_equipe where evento_id = v_pc) then
      insert into evento_equipe (evento_id, pessoa_id, papel)
      select v_pc, p.id, x.papel
        from (values ('f1c7f1c7-0000-4000-8000-000000000001'::uuid, 'Coordenação'), ('f1c7f1c7-0000-4000-8000-000000000006'::uuid, 'Hospedagem'),
                     ('f1c7f1c7-0000-4000-8000-000000000005'::uuid, 'Transporte'), ('f1c7f1c7-0000-4000-8000-000000000009'::uuid, 'Cozinha')) as x(id, papel)
        join pessoas p on p.id = x.id;
    end if;

    if not exists (select 1 from tarefas where evento_id = v_pc) then
      insert into tarefas (id, evento_id, titulo, prazo, responsavel_id, feita_em)
      select ('f1c7e7e7-0006-4000-8000-' || lpad(x.n::text, 12, '0'))::uuid, v_pc, x.titulo, x.prazo::date, p.id, x.feita::timestamptz
        from (values (1, 'Reservar o sítio', '2026-12-05', 'f1c7f1c7-0000-4000-8000-000000000001', '2026-12-03 10:00-03'),
                     (2, 'Fechar contrato dos ônibus', '2026-12-20', 'f1c7f1c7-0000-4000-8000-000000000005', null),
                     (3, 'Definir cardápio', '2027-01-08', 'f1c7f1c7-0000-4000-8000-000000000009', null),
                     (4, 'Distribuir os quartos', '2027-01-29', 'f1c7f1c7-0000-4000-8000-000000000006', null),
                     (5, 'Imprimir pulseiras', '2027-02-01', null, null)) as x(n, titulo, prazo, quem, feita)
        left join pessoas p on p.id = x.quem::uuid;
    end if;
  end if;

  -- ---------------------------------------------------------------- Louvor: tarefas do ministério (só se tiver a equipe de teste)
  select m.id into v_louvor from ministerios m where m.igreja_id = v_igreja and m.slug = 'louvor'
     and exists (select 1 from ministerio_membros mm where mm.ministerio_id = m.id and mm.pessoa_id::text like 'de300000-%');
  if v_louvor is not null and not exists (select 1 from tarefas where ministerio_id = v_louvor) then
    v_dia := (now() at time zone 'America/Sao_Paulo')::date;
    insert into tarefas (id, ministerio_id, titulo, prazo) values
      ('f1c7e7e7-0006-4000-8000-000000000011', v_louvor, 'Trocar as cordas do violão', v_dia + 3),
      ('f1c7e7e7-0006-4000-8000-000000000012', v_louvor, 'Revisar as cifras do Natal', v_dia + 1);
  end if;
end $$;
