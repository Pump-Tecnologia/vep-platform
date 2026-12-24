-- =====================================================================
-- Seed FICTÍCIO dos ajustes de evento: local, barraca e infos úteis nos
-- eventos de exemplo. Só mexe em evento marcado como fictício. As infos
-- somem com remover-dados-ficticios.sql. Pode rodar de novo.
-- =====================================================================
do $$
declare v uuid;
begin
  update eventos set local = 'Costa do Sol, Nova Viçosa', alojamentos = '{quarto,barraca}'
   where slug in ('power-camp-2027', 'conferencia-profetica-2027') and descricao like '%DADOS FICTÍCIOS%';
  update eventos set local = 'Na igreja' where slug = 'fire-2027' and descricao like '%DADOS FICTÍCIOS%';

  select id into v from eventos where slug = 'power-camp-2027' and descricao like '%DADOS FICTÍCIOS%';
  if v is not null then
    insert into evento_informacoes (id, evento_id, tipo, titulo, texto, ordem) values
      ('f1c7e7e7-0009-4000-8000-000000000001', v, 'util', 'Alojamento', 'Dá pra ficar em quarto ou barraca. Você escolhe na inscrição.', 0),
      ('f1c7e7e7-0009-4000-8000-000000000002', v, 'util', 'Alimentação', 'Texto fictício: todas as refeições estão inclusas.', 1)
    on conflict (id) do nothing;
  end if;
end $$;
