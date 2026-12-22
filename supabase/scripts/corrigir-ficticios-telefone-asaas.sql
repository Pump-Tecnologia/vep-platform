-- Só pra quem JÁ rodou a versão anterior do dados-ficticios-producao.sql.
-- Troca os telefones fictícios com DDD 33 (pareciam números reais) por DDD 00
-- e marca a cobrança PIX fictícia da loja pra o cron nunca chamar a Asaas.
-- Pode rodar mais de uma vez.
begin;
update pessoas set telefone = '00' || substr(telefone, 3)
 where telefone like '33%'
   and (id::text like 'f1c70000-%' or id::text like 'de300000-%' or nome like '%(teste)');
update pagamentos set asaas_cancelado_em = coalesce(asaas_cancelado_em, now()),
       observacao = 'Fictício: não existe na Asaas'
 where asaas_payment_id = 'pay_ficticio_pendente';
commit;
