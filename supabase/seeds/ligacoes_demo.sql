-- =====================================================================
-- Seed FICTÍCIO das ligações: batismos, uma rede com meta menor (pra ver
-- célula pronta no radar) e duas indicações abertas. Só mexe em quem é de
-- teste; some com remover-dados-ficticios.sql. Rodar DEPOIS de celulas.sql,
-- ministerios_demo.sql e escolas_demo.sql. Pode rodar de novo.
-- =====================================================================
do $$
declare
  ig constant uuid := '00000000-0000-0000-0000-000000000001';
  c record; k int := 0;
begin
  update pessoas p set batizado = true, batizado_em = cp.desde + 60
    from celula_participantes cp join celulas ce on ce.id = cp.celula_id
   where cp.pessoa_id = p.id and cp.ate is null and cp.funcao <> 'frequentador' and ce.igreja_id = ig and ce.nome like '[teste]%'
     and p.nome like '%(teste)' and not p.batizado and cp.desde + 60 < current_date;

  update estruturas set meta_membros = 8
   where id = (select id from estruturas where igreja_id = ig and nome like '[teste]%' and pai_id is null order by nome limit 1) and meta_membros is null;

  for c in
    select ce.id, l.pessoa_id as lider, m.pessoa_id from celulas ce
    join lateral (select pessoa_id from celula_participantes where celula_id = ce.id and ate is null and funcao = 'lider' order by id limit 1) l on true
    join lateral (select pessoa_id from celula_participantes where celula_id = ce.id and ate is null and funcao = 'membro' order by id limit 1) m on true
    where ce.igreja_id = ig and ce.nome like '[teste]%' order by ce.nome limit 2
  loop
    k := k + 1;
    if not exists (select 1 from indicacoes where pessoa_id = c.pessoa_id) then
      perform indicar_pessoa(c.pessoa_id, c.id,
        case when k = 1 then (select id from escolas where igreja_id = ig and forma_lider and ativa order by ordem limit 1) end,
        case when k = 2 then (select id from ministerios where igreja_id = ig and slug = 'louvor') end, c.lider, '[teste] Tem se destacado na célula.');
    end if;
  end loop;
end $$;
