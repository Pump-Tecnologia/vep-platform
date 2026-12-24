-- =====================================================================
-- Seed FICTÍCIO das escolas: 3 aulas, 2 materiais, 1 trabalho e 1 prova
-- da Escola de Células 1. Tudo com "[teste]" no título; some com
-- supabase/scripts/remover-dados-ficticios.sql. Rodar DEPOIS de
-- celulas.sql e loja.sql. Pode rodar de novo sem duplicar.
-- =====================================================================
do $$
declare
  ig constant uuid := '00000000-0000-0000-0000-000000000001';
  niv uuid; tur uuid; tra uuid; pro uuid; aluno record; ent uuid; k int := 0;
begin
  select t.nivel_id, t.id into niv, tur from escola_turmas t where t.igreja_id = ig and t.nome = '[teste] Escola 1 - Turma terça';
  if niv is null or exists (select 1 from escola_atividades where nivel_id = niv and titulo like '[teste]%') then return; end if;

  insert into escola_conteudos (nivel_id, numero, titulo, resumo) values
    (niv, 1, '[teste] O que é uma célula', 'Texto fictício.'), (niv, 2, '[teste] O papel do líder', 'Texto fictício.'),
    (niv, 3, '[teste] Como conduzir o encontro', 'Texto fictício.')
  on conflict do nothing;
  insert into escola_materiais (nivel_id, aula_numero, tipo, titulo, url) values
    (niv, null, 'pdf', '[teste] Apostila do módulo', 'https://example.com/apostila.pdf'),
    (niv, 1, 'video', '[teste] Vídeo da aula 1', 'https://example.com/aula-1');

  insert into escola_atividades (nivel_id, tipo, titulo, instrucoes) values
    (niv, 'trabalho', '[teste] Relato de um encontro', 'Conte como foi o encontro da sua célula nesta semana.') returning id into tra;
  insert into escola_atividades (nivel_id, tipo, titulo, instrucoes, nota_corte, aceita_atraso) values
    (niv, 'prova', '[teste] Prova de exemplo', 'Prova fictícia, com nota de corte 6.', 6, false) returning id into pro;
  insert into escola_questoes (atividade_id, ordem, tipo, enunciado, opcoes, correta, valor) values
    (pro, 1, 'multipla', 'Pergunta fictícia: qual é a segunda opção?', '{Primeira,Segunda,Terceira}', 2, 4),
    (pro, 2, 'dissertativa', 'Pergunta fictícia: escreva uma frase.', '{}', null, 6);
  perform marcar_atividade(tur, tra, now() - interval '5 days', now() + interval '2 days');
  perform marcar_atividade(tur, pro, now() - interval '1 day', now() + interval '6 days');

  for aluno in select id from escola_matriculas where turma_id = tur and status = 'ativa' order by id limit 8 loop
    k := k + 1;
    ent := enviar_atividade(aluno.id, tra, 'Relato fictício do encontro.');
    if k <= 4 then update escola_entregas set status = 'corrigida', nota = 6 + k * 0.5, corrigida_em = now() where id = ent; end if;
  end loop;

  insert into escola_nivel_produtos (nivel_id, produto_id)
  select niv, id from produtos where igreja_id = ig and nome = 'Escola de Células 1' on conflict do nothing;
end $$;
