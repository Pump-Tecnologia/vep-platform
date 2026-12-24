-- =====================================================================
-- Seed FICTÍCIO de células, trilha, discipulado, escola e saúde.
-- Tudo aqui é dado de TESTE: pessoas têm "(teste)" no nome e telefone
-- 3390000xxxx; estruturas e células têm "[teste]". Trocar pelo material
-- oficial da igreja (redes, livros do GUI, critérios de saúde, escola).
-- Para apagar: ver bloco "limpeza" no fim do arquivo (comentado).
-- =====================================================================
do $$
declare
  ig constant uuid := '00000000-0000-0000-0000-000000000001';
  nomes_m text[] := array['João','Pedro','Lucas','Mateus','Tiago','Paulo','André','Felipe','Gabriel','Rafael','Daniel','Samuel','Davi','Caleb','Josué','Elias','Marcos','Bruno','Diego','Thiago'];
  nomes_f text[] := array['Maria','Ana','Júlia','Larissa','Beatriz','Rebeca','Sara','Raquel','Débora','Ester','Rute','Lídia','Priscila','Marta','Joana','Carla','Camila','Letícia','Alana','Bianca'];
  sobrenomes text[] := array['Silva','Souza','Oliveira','Santos','Pereira','Costa','Almeida','Ferreira','Rodrigues','Lima','Gomes','Ribeiro','Carvalho','Araújo','Barbosa'];
  bairros text[] := array['Centro','Santa Rita','Vila Bretas','Grã-Duquesa','Esplanada','São Pedro','Ilha dos Araújos','Jardim Pérola','Santos Dumont','Vila Isa','Universitário','São Paulo'];
  -- rede: nome, público, idade_min, idade_max, separa_sexo
  redes jsonb := '[
    {"nome":"Rede Kids","publico":"kids","min":6,"max":11,"sexo":true},
    {"nome":"Rede Teens","publico":"adolescentes","min":12,"max":17,"sexo":false},
    {"nome":"Rede Jovens","publico":"jovens","min":18,"max":25,"sexo":false},
    {"nome":"Rede Solteiros","publico":"solteiros","min":26,"max":45,"sexo":true},
    {"nome":"Rede Casais","publico":"casais","min":null,"max":null,"sexo":false},
    {"nome":"Rede Adultos","publico":"adultos","min":40,"max":null,"sexo":false}]';
  r jsonb; rede_id uuid; sup_id uuid; cel_id uuid; pid uuid; lider uuid; lt uuid; enc uuid;
  seq int := 0; ncel int := 0; s int; k int; w int; idade int; sx sexo; nmembros int;
  etapa_enc uuid; etapa_gui uuid; gui uuid[]; etapa_ec1 uuid; etapa_ec2 uuid; etapa_ep uuid;
  esc uuid; nivel1 uuid; nivel2 uuid; turma uuid; disc uuid;
  membros uuid[];

begin
  perform setseed(0.42);

  -- ---------------- trilha ----------------
  insert into trilha_etapas (igreja_id, codigo, nome, ordem, descricao) values
    (ig, 'encontro', 'Encontro com Deus', 1, 'Retiro de fim de semana (texto fictício).') returning id into etapa_enc;
  insert into trilha_etapas (igreja_id, codigo, nome, ordem, descricao) values
    (ig, 'gui', 'Discipulado GUI', 2, 'Módulos estudados com o discipulador (fictício).') returning id into etapa_gui;
  for k in 1..4 loop
    insert into trilha_etapas (igreja_id, pai_id, codigo, nome, ordem, livro) values
      (ig, etapa_gui, 'gui-' || k, 'GUI ' || k || ' - ' || (array['Novo nascimento','Vida com Deus','Comunhão','Multiplicação'])[k], k,
       'Livro GUI ' || k || ' (fictício)')
    returning id into pid;
    gui := gui || pid;
  end loop;
  insert into trilha_etapas (igreja_id, codigo, nome, ordem, livro) values
    (ig, 'escola-1', 'Escola de Células 1', 3, 'Livro Escola de Células 1') returning id into etapa_ec1;
  insert into trilha_etapas (igreja_id, codigo, nome, ordem, livro) values
    (ig, 'escola-2', 'Escola de Células 2', 4, 'Livro Escola de Células 2') returning id into etapa_ec2;
  insert into trilha_etapas (igreja_id, codigo, nome, ordem, descricao) values
    (ig, 'escola-pastores', 'Escola de Pastores / outro ministério', 5, 'Escolha da pessoa após a Escola 2.') returning id into etapa_ep;

  -- ---------------- escola ----------------
  insert into escolas (igreja_id, nome, ordem, forma_lider) values (ig, 'Escola de Células', 1, true)
    on conflict (igreja_id, nome) do update set nome = excluded.nome returning id into esc;
  insert into escola_niveis (igreja_id, escola_id, nome, ordem, total_aulas, frequencia_min, livro, trilha_etapa_id)
    values (ig, esc, 'Escola de Células 1', 1, 40, 75, 'Livro Escola de Células 1', etapa_ec1) returning id into nivel1;
  insert into escola_niveis (igreja_id, escola_id, nome, ordem, total_aulas, frequencia_min, pre_requisito_id, livro, trilha_etapa_id)
    values (ig, esc, 'Escola de Células 2', 2, 40, 75, nivel1, 'Livro Escola de Células 2', etapa_ec2) returning id into nivel2;
  -- Escola de Pastores: existe na igreja, mas fica fechada e sem número de aulas até chegar o material
  insert into escolas (igreja_id, nome, ordem) values (ig, 'Escola de Pastores', 2)
    on conflict (igreja_id, nome) do update set nome = excluded.nome returning id into esc;
  insert into escola_niveis (igreja_id, escola_id, nome, ordem, ativo) values (ig, esc, 'Escola de Pastores 1', 1, false) returning id into pid;
  insert into escola_niveis (igreja_id, escola_id, nome, ordem, ativo, pre_requisito_id) values (ig, esc, 'Escola de Pastores 2', 2, false, pid);

  -- ---------------- saúde do líder em treinamento (critérios fictícios) ----------------
  insert into saude_criterios (igreja_id, codigo, nome, descricao, tipo, meta, peso, ordem) values
    (ig, 'frequencia_celula', 'Presença na célula', '% de presença nas últimas 8 semanas', 'auto', 80, 2, 1),
    (ig, 'pessoas_geradas', 'Pessoas geradas', 'Discípulos ativos + visitantes consolidados (6 meses)', 'auto', 3, 3, 2),
    (ig, 'trilha', 'Trilha concluída', 'Etapas da trilha concluídas', 'auto', 4, 1, 3),
    (ig, 'escola', 'Frequência na escola', '% de presença na turma atual', 'auto', 75, 2, 4),
    (ig, 'relatorios_em_dia', 'Relatórios em dia', '% de encontros com relatório (célula)', 'auto', 90, 1, 5),
    (ig, 'vida_devocional', 'Vida devocional', 'Nota do supervisor (0 a 10)', 'manual', 10, 2, 6),
    (ig, 'carater', 'Caráter e testemunho', 'Nota do supervisor (0 a 10)', 'manual', 10, 2, 7),
    (ig, 'servir', 'Serve na célula', 'Nota do supervisor (0 a 10)', 'manual', 10, 1, 8)
  on conflict do nothing;

  -- turma atual da Escola 1 (começou há ~4 meses, terça 20h)
  insert into escola_turmas (nivel_id, igreja_id, nome, inicio, dia_semana, horario, local)
    values (nivel1, ig, '[teste] Escola 1 - Turma terça', (current_date - 120) - extract(dow from current_date - 120)::int + 2,
            2, '20:00', 'Templo sede, sala 3')
    returning id into turma;
  perform gerar_aulas(turma);

  -- ---------------- redes, supervisões, células ----------------
  for r in select * from jsonb_array_elements(redes) loop
    seq := seq + 1;
    insert into pessoas (nome, telefone, sexo) values
      ('Pr. ' || nomes_m[1 + (seq * 3) % 20] || ' ' || sobrenomes[1 + seq % 15] || ' (teste)', '0090000' || lpad((seq)::text, 4, '0'), 'M')
      returning id into pid;
    insert into vinculos (pessoa_id, igreja_id, status) values (pid, ig, 'membro');
    insert into estruturas (igreja_id, nivel, nome, publico, responsavel_id)
      values (ig, 'rede', '[teste] ' || (r->>'nome'), r->>'publico', pid) returning id into rede_id;

    for s in 1..2 loop
      seq := seq + 1;
      insert into pessoas (nome, telefone, sexo) values
        (nomes_m[1 + (seq * 7) % 20] || ' ' || sobrenomes[1 + (seq * 2) % 15] || ' (teste)', '0090000' || lpad(seq::text, 4, '0'), 'M')
        returning id into pid;
      insert into vinculos (pessoa_id, igreja_id, status) values (pid, ig, 'membro');
      insert into estruturas (igreja_id, pai_id, nivel, nome, publico, responsavel_id)
        values (ig, rede_id, 'supervisao', '[teste] Supervisão ' || s || ' - ' || (r->>'nome'), r->>'publico', pid)
        returning id into sup_id;

      for k in 1..2 loop
        ncel := ncel + 1;
        sx := case when (r->>'sexo')::boolean then (case when k = 1 then 'M' else 'F' end)::sexo else null end;
        insert into celulas (igreja_id, estrutura_id, nome, publico, sexo, idade_min, idade_max, dia_semana, horario,
                             bairro, cidade, uf, inicio)
          values (ig, sup_id, '[teste] Célula ' || (array['Ágape','Shalom','Ebenézer','Betel','Maranata','Emanuel','Hosana','Siloé','Peniel','Getsêmani','Sião','Canaã'])[1 + ncel % 12] || ' ' || ncel,
                  r->>'publico', sx, (r->>'min')::smallint, (r->>'max')::smallint,
                  (array[2,3,4,5,6])[1 + ncel % 5], (array['19:30','20:00'])[1 + ncel % 2]::time,
                  bairros[1 + ncel % 12], 'Governador Valadares', 'MG', current_date - 400)
          returning id into cel_id;

        membros := '{}';
        nmembros := 6 + floor(random() * 6)::int;
        for w in 0..nmembros + 2 loop
          seq := seq + 1;
          idade := coalesce((r->>'min')::int, 30) + floor(random() * 8)::int;
          insert into pessoas (nome, telefone, sexo, data_nascimento) values (
            case when coalesce(sx, (array['M','F'])[1 + seq % 2]::sexo) = 'M'
                 then nomes_m[1 + floor(random() * 20)::int] else nomes_f[1 + floor(random() * 20)::int] end
              || ' ' || sobrenomes[1 + floor(random() * 15)::int] || ' (teste)',
            '0090000' || lpad(seq::text, 4, '0'),
            coalesce(sx, (array['M','F'])[1 + seq % 2]::sexo),
            current_date - (idade * 365 + floor(random() * 365)::int))
          returning id into pid;
          insert into vinculos (pessoa_id, igreja_id, status) values (pid, ig, case when w < nmembros then 'membro' else 'frequentador' end::status_vinculo);
          insert into celula_participantes (celula_id, pessoa_id, funcao, desde) values (cel_id, pid,
            case w when 0 then 'lider' when 1 then 'lider_treinamento' when 2 then 'anfitriao'
                   else case when w < nmembros then 'membro' else 'frequentador' end end::funcao_celula,
            current_date - 300 + w * 10);
          membros := membros || pid;
        end loop;
        lider := membros[1]; lt := membros[2];

        -- trilha: líder concluiu tudo até Escola 2; LT até parte do GUI; membros variados
        insert into pessoa_trilha (pessoa_id, etapa_id, concluida_em)
          select lider, e, current_date - 200 from unnest(array[etapa_enc, etapa_gui, etapa_ec1, etapa_ec2] || gui) e;
        insert into pessoa_trilha (pessoa_id, etapa_id, concluida_em)
          select lt, e, current_date - 90 from unnest(array[etapa_enc] || gui[1:1 + ncel % 3]) e;
        insert into pessoa_trilha (pessoa_id, etapa_id, concluida_em)
          select m, etapa_enc, current_date - 60 from unnest(membros[3:]) m where random() < 0.5;

        -- discipulado: líder discipula o LT; LT discipula 0-2 membros
        insert into discipulados (igreja_id, discipulador_id, discipulo_id, etapa_atual_id, desde)
          values (ig, lider, lt, gui[least(4, 2 + ncel % 3)], current_date - 150) returning id into disc;
        insert into discipulado_encontros (discipulado_id, inicio, realizado, etapa_id, notas)
          select disc, now() - make_interval(days => d), true, gui[least(4, 2 + ncel % 3)], 'Encontro (teste)'
          from unnest(array[40, 26, 12]) d;
        for w in 1..(ncel % 3) loop
          insert into discipulados (igreja_id, discipulador_id, discipulo_id, etapa_atual_id, desde)
            values (ig, lt, membros[3 + w], gui[1], current_date - 60) returning id into disc;
          -- metade está parada há mais de 3 semanas (dispara lembrete), metade com encontro agendado
          insert into discipulado_encontros (discipulado_id, inicio, realizado, etapa_id)
            values (disc, now() - make_interval(days => 25 + w), true, gui[1]);
          if ncel % 2 = 0 then
            insert into discipulado_encontros (discipulado_id, inicio, realizado, etapa_id)
              values (disc, date_trunc('hour', now()) + interval '1 day 2 hours', false, gui[1]);
          end if;
        end loop;

        -- LT na Escola 1
        insert into escola_matriculas (turma_id, pessoa_id) values (turma, lt) on conflict do nothing;

        -- notas manuais de saúde do LT (supervisor)
        insert into saude_avaliacoes (pessoa_id, criterio_id, nota, avaliado_por)
          select lt, c.id, 5 + floor(random() * 6), (select responsavel_id from estruturas where id = sup_id)
          from saude_criterios c where c.igreja_id = ig and c.tipo = 'manual' and random() < 0.8;

        -- 8 semanas de encontros: relatório com 60-95% de presença; algumas células com o último sem relatório
        for w in 1..8 loop
          insert into encontros (celula_id, inicio)
            values (cel_id, ((current_date - w * 7 - ((extract(dow from current_date)::int - (array[2,3,4,5,6])[1 + ncel % 5] + 7) % 7))
                             + (array['19:30','20:00'])[1 + ncel % 2]::time) at time zone 'America/Sao_Paulo')
            on conflict do nothing returning id into enc;
          continue when enc is null or (w = 1 and ncel % 4 = 0);
          perform enviar_relatorio(enc,
            (select array_agg(m) from unnest(membros) m where random() < 0.6 + (ncel % 4) * 0.1),
            case when random() < 0.35 then jsonb_build_array(jsonb_build_object(
              'nome', nomes_f[1 + floor(random() * 20)::int] || ' Visitante (teste)',
              'telefone', '0091' || lpad(floor(random() * 9999999)::text, 7, '0'))) else '[]'::jsonb end,
            (random() < 0.15)::int::smallint,
            (2000 + floor(random() * 8000))::int, null, null, lider);
        end loop;
      end loop;
    end loop;
  end loop;

  -- chamada das aulas já passadas da escola (alguns alunos com faltas)
  insert into escola_presencas (aula_id, matricula_id, presente)
  select a.id, m.id, random() > 0.15
  from escola_aulas a join escola_matriculas m on m.turma_id = a.turma_id
  where a.turma_id = turma and a.inicio < now();

  -- estudo desta semana e da próxima (texto fictício)
  insert into estudos (igreja_id, semana, titulo, texto, publicado) values
    (ig, date_trunc('week', now() at time zone 'America/Sao_Paulo')::date, '[teste] Gratidão em todo tempo',
     E'Quebra-gelo: pelo que você é grato hoje?\nLouvor: 2 músicas\nPalavra: 1 Tessalonicenses 5.16-18\nPerguntas: 1) ... 2) ...\nOração e lanche', true),
    (ig, date_trunc('week', now() at time zone 'America/Sao_Paulo')::date + 7, '[teste] O poder da unidade',
     E'Quebra-gelo: conte um trabalho em equipe que deu certo\nPalavra: Salmo 133\nOração', true);

  perform gerar_encontros(21);
end $$;

-- Limpeza do seed fictício (rodar à mão quando os dados reais entrarem):
-- delete from celulas where nome like '[teste]%';            -- cascata: participantes, encontros, presenças
-- delete from estruturas where nome like '[teste]%' and pai_id is not null;
-- delete from estruturas where nome like '[teste]%';
-- delete from escola_turmas where nome like '[teste]%';
-- delete from estudos where titulo like '[teste]%';
-- delete from pessoas where nome like '%(teste)';              -- cascata: vínculos, trilha, discipulados, avaliações
