-- Remove os DADOS FICTÍCIOS da loja (ids começando com f1c7). Rodar uma vez,
-- antes de cadastrar os produtos reais. Não mexe em nada que a equipe cadastrou.
begin;
delete from pedidos   where id::text like 'f1c7%';            -- itens e pagamentos vão junto (cascade)
delete from variacoes where id::text like 'f1c7%';
delete from produtos  where id::text like 'f1c7%';
delete from papeis    where pessoa_id::text like 'f1c7%';
delete from acessos   where pessoa_id::text like 'f1c7%';
delete from vinculos  where pessoa_id::text like 'f1c7%';
delete from asaas_clientes where pessoa_id::text like 'f1c7%';
delete from pessoas   where id::text like 'f1c7%'
  and not exists (select 1 from pedidos p where p.comprador_id = pessoas.id or p.vendedor_id = pessoas.id);
commit;
