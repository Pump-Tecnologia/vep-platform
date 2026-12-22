-- Seed de desenvolvimento. Valores, datas e vagas do Power Camp são PLACEHOLDERS:
-- substituir pelos dados reais assim que a equipe confirmar.
insert into organizacoes (id, nome, slug) values
  ('00000000-0000-0000-0000-0000000000f0', 'Vida e Paz Church', 'vida-e-paz');

insert into igrejas (id, organizacao_id, nome, slug, cidade, uf) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f0', 'Vida e Paz Church - Sede', 'vida-e-paz-sede', null, 'MG');

insert into eventos (id, igreja_id, slug, nome, descricao, inicio, fim, status, max_parcelas, tem_onibus, tem_hospedagem)
values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000001', 'power-camp-2027',
        'Power Camp 2027', 'Retiro de Carnaval da Vida e Paz.',
        '2027-02-06 08:00-03', '2027-02-09 18:00-03', 'publicado', 6, true, true);

insert into tipos_ingresso (id, evento_id, nome, idade_min, idade_max, ordem) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e1', 'Adulto', 12, null, 0),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000e1', 'Criança', 0, 11, 1);

insert into lotes (id, evento_id, nome, ordem, inicio, fim, vagas) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000e1', '1º lote', 1, '2026-11-01 00:00-03', '2026-12-01 00:00-03', null),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000e1', '2º lote', 2, '2026-12-01 00:00-03', '2027-01-10 00:00-03', null),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000e1', '3º lote', 3, '2027-01-10 00:00-03', '2027-02-05 00:00-03', null);

insert into precos (lote_id, tipo_ingresso_id, valor_centavos) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 30000),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2', 15000),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a1', 35000),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a2', 17500),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a1', 40000),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a2', 20000);

insert into onibus (evento_id, nome, cidade_saida, capacidade) values
  ('00000000-0000-0000-0000-0000000000e1', 'Ônibus 1', 'Governador Valadares', 46);

-- Ministério de Louvor da sede (funções e agenda padrão)
select criar_ministerio_louvor('00000000-0000-0000-0000-000000000001');
select criar_ministerio_midia('00000000-0000-0000-0000-000000000001');
