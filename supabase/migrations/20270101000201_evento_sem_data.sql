-- =====================================================================
-- Evento pode existir e ser publicado sem data: ela só aparece quando for
-- definida no painel. Sem data, nada dispara sozinho (Modo Evento,
-- lembretes, fila de quem ficou sem célula): toda comparação dá falso.
-- =====================================================================
alter table eventos
  alter column inicio drop not null,
  alter column fim drop not null,
  add constraint eventos_data_ck check ((inicio is null) = (fim is null));   -- ou as duas, ou nenhuma
