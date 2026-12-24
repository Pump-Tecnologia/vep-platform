-- =====================================================================
-- vep-platform: APAGA os dados fictícios de todos os módulos (os criados
-- pelo dados-ficticios-producao.sql). Mantém a estrutura: igreja, Louvor,
-- Mídia, agenda fixa, trilha/escola/critérios de saúde, quartos e o
-- evento Power Camp (só some quem é inscrito de teste). Se der erro, nada é apagado.
-- =====================================================================
begin;

-- ===== Eventos de exemplo, programação, informações e tarefas =====
-- Fire e Conferência só saem se ainda forem os de exemplo e sem inscrição.
delete from eventos where id::text like 'f1c7e7e7-%' and descricao like '[DADOS FICTÍCIOS]%'
  and not exists (select 1 from inscricoes i where i.evento_id = eventos.id);
delete from evento_programacao where id::text like 'f1c7e7e7-%';
delete from evento_informacoes where id::text like 'f1c7e7e7-%';
delete from tarefas where id::text like 'f1c7e7e7-%';

-- ===== App: mural e pedidos =====
delete from comunicados where id::text like 'f1c7a9a9-%';
delete from solicitacoes where id::text like 'f1c7a9a9-%';

-- ===== Power Camp =====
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

-- ===== Loja =====
-- Remove os DADOS FICTÍCIOS da loja (ids começando com f1c7). Rodar uma vez,
-- antes de cadastrar os produtos reais. Não mexe em nada que a equipe cadastrou.
delete from pedidos   where id::text like 'f1c7%';            -- itens e pagamentos vão junto (cascade)
delete from variacoes where id::text like 'f1c7%';
delete from produtos  where id::text like 'f1c7%';
delete from papeis    where pessoa_id::text like 'f1c7%';
delete from acessos   where pessoa_id::text like 'f1c7%';
delete from vinculos  where pessoa_id::text like 'f1c7%';
delete from asaas_clientes where pessoa_id::text like 'f1c7%';
delete from pessoas   where id::text like 'f1c7%'
  and not exists (select 1 from pedidos p where p.comprador_id = pessoas.id or p.vendedor_id = pessoas.id);

-- ===== Ministérios =====
-- Apaga os DADOS FICTÍCIOS de ministérios (seeds/ministerios_demo.sql).
-- Mantém Louvor/Mídia, funções e agenda fixa; volta a escala futura pra rascunho.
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

-- ===== Células, trilha, discipulado e escola =====
delete from acompanhamentos where celula_id in (select id from celulas where nome like '[teste]%');
delete from celulas where nome like '[teste]%';            -- cascata: participantes, encontros, presenças
delete from estruturas where nome like '[teste]%' and pai_id is not null;
delete from estruturas where nome like '[teste]%';
delete from escola_turmas where nome like '[teste]%';          -- cascata: aulas, matrículas, presenças, entregas
delete from escola_atividades where titulo like '[teste]%';    -- cascata: questões
delete from escola_conteudos where titulo like '[teste]%';
delete from escola_materiais where titulo like '[teste]%';
delete from estudos where titulo like '[teste]%';
-- pessoas de teste: solta/apaga tudo que aponta pra elas antes (avaliações, responsáveis etc.)
do $$
declare r record;
begin
  create temp table _teste_p on commit drop as select id from pessoas where nome like '%(teste)';
  for r in
    select c.conrelid::regclass as t, a.attname as col, a.attnotnull as nn
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'pessoas'::regclass and c.confdeltype in ('a', 'r')
  loop
    if r.nn then
      execute format('delete from %s where %I in (select id from _teste_p)', r.t, r.col);
    else
      execute format('update %s set %I = null where %I in (select id from _teste_p)', r.t, r.col, r.col);
    end if;
  end loop;
  delete from pessoas where id in (select id from _teste_p);   -- cascata: vínculos, trilha, discipulados
end $$;

commit;
