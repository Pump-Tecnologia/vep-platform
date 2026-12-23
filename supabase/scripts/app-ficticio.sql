-- =====================================================================
-- DADOS FICTÍCIOS do app dos membros: avisos do mural e pedidos pra igreja.
-- Rodar depois dos outros fictícios (usa as pessoas de teste). Pode repetir.
-- Ids começam com f1c7a9a9. Não manda push. Apagar: remover-dados-ficticios.sql.
-- =====================================================================
do $$
declare v_igreja uuid; v_louvor uuid; v_pc uuid; v_celula uuid; v_gente uuid[];
begin
  select id into v_igreja from igrejas where slug = 'vida-e-paz-sede';
  if v_igreja is null then return; end if;
  select id into v_louvor from ministerios where igreja_id = v_igreja and slug = 'louvor';
  select id into v_pc from eventos where slug = 'power-camp-2027';
  select id into v_celula from celulas where igreja_id = v_igreja and nome like '[teste]%' and status = 'ativa' order by nome limit 1;

  insert into comunicados (id, igreja_id, alvo, alvo_id, titulo, texto, publicado_em)
  select x.id::uuid, v_igreja, x.alvo, x.alvo_id, x.titulo, x.texto, now() - x.ha
    from (values
      ('f1c7a9a9-0001-4000-8000-000000000001', 'igreja', null::uuid, 'Culto da virada', 'Dia 31 começa às 21h. Chega cedo pra pegar lugar e traz um prato de doce pra ceia. (exemplo)', interval '3 hours'),
      ('f1c7a9a9-0001-4000-8000-000000000002', 'evento', v_pc, 'Lista do que levar está pronta', 'Abre o Power Camp aqui no app e vai marcando o que já está na mala. (exemplo)', interval '1 day'),
      ('f1c7a9a9-0001-4000-8000-000000000003', 'ministerio', v_louvor, 'Ensaio de terça', 'Começa 19h30 com passagem de som. Quem canta chega 19h45. (exemplo)', interval '2 days'),
      ('f1c7a9a9-0001-4000-8000-000000000004', 'celula', v_celula, 'Lanche dessa semana', 'Cada família leva um salgado. Suco é por minha conta. (exemplo)', interval '4 days')
    ) as x(id, alvo, alvo_id, titulo, texto, ha)
   where x.alvo = 'igreja' or x.alvo_id is not null
  on conflict (id) do nothing;
  update comunicados c set destinatarios = (select count(distinct p) from publico_do_comunicado(c.igreja_id, c.alvo, c.alvo_id, c.publico) p)
   where c.id::text like 'f1c7a9a9-%';

  select array_agg(id order by nome) into v_gente from (
    select p.id, p.nome from pessoas p join vinculos v on v.pessoa_id = p.id and v.igreja_id = v_igreja
     where p.nome like '%(teste)' and not exists (select 1 from ministerio_membros m where m.pessoa_id = p.id)
       and coalesce(p.data_nascimento, '1990-01-01') < '2005-01-01' order by p.nome limit 4) t;
  if coalesce(array_length(v_gente, 1), 0) < 4 then return; end if;
  insert into solicitacoes (id, igreja_id, pessoa_id, tipo, ministerio_id, texto, com_lider, created_at) values
    ('f1c7a9a9-0002-4000-8000-000000000001', v_igreja, v_gente[1], 'oracao', null, 'Pela cirurgia da minha mãe na sexta. (exemplo)', true, now() - interval '5 hours'),
    ('f1c7a9a9-0002-4000-8000-000000000002', v_igreja, v_gente[2], 'batismo', null, null, false, now() - interval '1 day'),
    ('f1c7a9a9-0002-4000-8000-000000000003', v_igreja, v_gente[3], 'conversa', null, 'Queria conversar sobre o casamento. (exemplo)', false, now() - interval '2 days')
  on conflict do nothing;
  if v_louvor is not null then
    insert into solicitacoes (id, igreja_id, pessoa_id, tipo, ministerio_id, texto, created_at)
    values ('f1c7a9a9-0002-4000-8000-000000000004', v_igreja, v_gente[4], 'servir', v_louvor, 'Toco baixo há 3 anos. (exemplo)', now() - interval '8 hours')
    on conflict do nothing;
  end if;
  -- Exemplo não acorda ninguém
  delete from notificacoes where chave like 'solicitacao:f1c7a9a9-%';
end $$;
