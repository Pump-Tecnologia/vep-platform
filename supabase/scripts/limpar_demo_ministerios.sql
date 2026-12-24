-- Apaga os DADOS FICTÍCIOS de ministérios (seeds/ministerios_demo.sql).
-- Mantém Louvor/Mídia, funções e agenda fixa; volta a escala futura pra rascunho.
begin;
delete from repertorio_itens where musica_id in (select id from musicas where 'demo' = any (tags));
delete from repertorio_itens where ministro_id::text like 'de300000-%';
delete from musicas where 'demo' = any (tags);
delete from compromissos where tipo = 'ensaio' and titulo = 'Ensaio (teste)';
delete from culto_itens where conduz like '%(teste)';
update cultos set paleta = '{}', roupa = null, referencias = '{}' where roupa like '%(teste)';
delete from pessoas where id::text like 'de300000-%';   -- cascata: membros, funções, escalas, trocas, indisponibilidades, tons
delete from ministerios where slug = 'recepcao' and descricao like 'EXEMPLO FICTÍCIO%';
update compromissos set escala_status = 'rascunho', escala_publicada_em = null,
       repertorio_status = 'rascunho', repertorio_enviado_em = null, repertorio_aprovado_em = null
 where inicio > now() and not exists (select 1 from escalas e where e.compromisso_id = compromissos.id);
commit;
