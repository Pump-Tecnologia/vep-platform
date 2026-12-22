-- =====================================================================
-- Apaga os DADOS FICTÍCIOS do Power Camp 2027 (inscritos, pedidos,
-- pagamentos, check-ins e pessoas de teste). O evento, tipos, lotes,
-- ônibus e quartos FICAM: é só editar pelo painel com os dados reais.
-- Para apagar o evento inteiro também, descomente o bloco do final.
-- Pega também quem foi importado pela planilha fictícia (telefone (00) 99998-xxxx)
-- e qualquer pedido/inscrição de teste feito no evento enquanto estava em teste.
-- =====================================================================
begin;

create temp table _pf_pessoas on commit drop as
  select id from pessoas
   where id::text like 'f1c7f1c7-%' or telefone like '000999%' or telefone like '00999980%';

create temp table _pf_pedidos on commit drop as
  select distinct pedido_id as id from inscricoes where evento_id = '00000000-0000-0000-0000-0000000000e1'
  union
  select id from pedidos where comprador_id in (select id from _pf_pessoas);

delete from fila_whatsapp where pedido_id in (select id from _pf_pedidos) or pessoa_id in (select id from _pf_pessoas);
delete from checkins where inscricao_id in (select id from inscricoes where pedido_id in (select id from _pf_pedidos));
delete from inscricoes where pedido_id in (select id from _pf_pedidos);
delete from pedidos where id in (select id from _pf_pedidos);   -- pagamentos, histórico e reembolsos vão junto
delete from pessoas where id in (select id from _pf_pessoas);

update eventos set descricao = 'Retiro de Carnaval da Vida e Paz.', local = null
 where id = '00000000-0000-0000-0000-0000000000e1';

-- Apagar o evento inteiro (descomente):
-- delete from eventos where id = '00000000-0000-0000-0000-0000000000e1';

commit;
