#!/usr/bin/env bash
# Gera os SQLs pra colar no SQL Editor do Supabase de produção:
#   producao-dev.sql              migrações 20261221 a 24 + grants do service_role + Louvor/Mídia
#   producao-painel.sql           painel geral: perfis/acessos e financeiro (migrações 20261225)
#   producao-central.sql          central do evento + app dos membros (migrações 20261226) + exemplos fictícios
#   producao-modo-evento.sql      Modo Evento e avisos durante o evento (migração 20261227)
#   producao-celulas.sql          células: cuidado, supervisão e termômetro (migração 20261228)
#   producao-ministerios.sql      culto único e Louvor completo (migração 20261229)
#   producao-escolas.sql          Escola > Módulo > Turma, entregas, provas e progressão (migração 20261230)
#   producao-ligacoes.sql        jornada, encaminhamento, indicação, funil e radar (migração 20261231)
#   producao-ajustes.sql         nome da célula, barraca, lotes, infos e quem comprou, evento sem data (migrações 20270101)
#   dados-ficticios-producao.sql  seeds fictícios de todos os módulos, com a igreja buscada pelo slug
# Uso: scripts/sql-producao.sh [pasta-de-saida]   (padrão: /tmp)
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-/tmp}"
SEDE="(select id from igrejas where slug = 'vida-e-paz-sede')"
GRANTS="grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;"

{
  echo "-- vep-platform: leva a branch dev pra produção. Gerado por scripts/sql-producao.sh em $(date +%F)."
  echo "-- Rodar UMA vez no SQL Editor do Supabase ANTES de mergear dev -> main. Se der erro, nada é aplicado."
  echo; echo "begin;"; echo; echo "$GRANTS"
  echo "alter default privileges in schema public grant all on tables to service_role;"
  echo "alter default privileges in schema public grant all on sequences to service_role;"
  echo "alter default privileges in schema public grant execute on functions to service_role;"
  for m in supabase/migrations/2026122[1-4]*.sql; do echo; echo "-- ===== $(basename "$m") ====="; cat "$m"; done
  echo; echo "-- permissões nas tabelas novas (garantia)"; echo "$GRANTS"
  echo; echo "-- Louvor e Mídia já criados em cada igreja cadastrada"
  echo "select criar_ministerio_louvor(id), criar_ministerio_midia(id) from igrejas;"
  echo; echo "commit;"
} > "$OUT/producao-dev.sql"

{
  echo "-- vep-platform: painel geral com perfis de acesso. Gerado por scripts/sql-producao.sh em $(date +%F)."
  echo "-- Rodar UMA vez, DEPOIS do producao-dev.sql e ANTES de publicar o código novo. Se der erro, nada é aplicado."
  echo; echo "begin;"; echo; echo "$GRANTS"
  for m in supabase/migrations/20261225*.sql; do echo; echo "-- ===== $(basename "$m") ====="; cat "$m"; done
  echo; echo "$GRANTS"; echo; echo "commit;"
  echo "notify pgrst, 'reload schema';"
} > "$OUT/producao-painel.sql"

{
  echo "-- vep-platform: central do evento, ministérios e app dos membros. Gerado por scripts/sql-producao.sh em $(date +%F)."
  echo "-- Rodar UMA vez, DEPOIS do producao-painel.sql e ANTES do merge. Se der erro, nada é aplicado."
  echo "-- No fim cria os exemplos fictícios (Fire, Conferência Profética, programação do Power Camp); some com remover-dados-ficticios.sql."
  echo; echo "begin;"; echo; echo "$GRANTS"
  for m in supabase/migrations/20261226*.sql; do echo; echo "-- ===== $(basename "$m") ====="; cat "$m"; done
  echo; echo "-- ===== scripts/eventos-ficticios.sql ====="; cat supabase/scripts/eventos-ficticios.sql
  echo; echo "$GRANTS"; echo; echo "commit;"
  echo "notify pgrst, 'reload schema';"
} > "$OUT/producao-central.sql"

{
  echo "-- vep-platform: Modo Evento e avisos durante o evento. Gerado por scripts/sql-producao.sh em $(date +%F)."
  echo "-- Rodar UMA vez, DEPOIS do producao-central.sql e ANTES do merge. Se der erro, nada é aplicado."
  echo; echo "begin;"; echo; echo "$GRANTS"
  for m in supabase/migrations/20261227*.sql; do echo; echo "-- ===== $(basename "$m") ====="; cat "$m"; done
  echo; echo "$GRANTS"; echo; echo "commit;"
  echo "notify pgrst, 'reload schema';"
} > "$OUT/producao-modo-evento.sql"

{
  echo "-- vep-platform: células, cuidado com as pessoas, supervisão e termômetro. Gerado por scripts/sql-producao.sh em $(date +%F)."
  echo "-- Rodar UMA vez, DEPOIS do producao-modo-evento.sql e ANTES do merge. Se der erro, nada é aplicado."
  echo; echo "begin;"; echo; echo "$GRANTS"
  for m in supabase/migrations/20261228*.sql; do echo; echo "-- ===== $(basename "$m") ====="; cat "$m"; done
  echo; echo "$GRANTS"; echo; echo "commit;"
  echo "notify pgrst, 'reload schema';"
} > "$OUT/producao-celulas.sql"

{
  echo "-- vep-platform: culto único, ordem do culto e Louvor. Gerado por scripts/sql-producao.sh em $(date +%F)."
  echo "-- Rodar UMA vez, DEPOIS do producao-celulas.sql e ANTES do merge. Se der erro, nada é aplicado."
  echo; echo "begin;"; echo; echo "$GRANTS"
  for m in supabase/migrations/20261229*.sql; do echo; echo "-- ===== $(basename "$m") ====="; cat "$m"; done
  echo; echo "$GRANTS"; echo; echo "commit;"
  echo "notify pgrst, 'reload schema';"
} > "$OUT/producao-ministerios.sql"

{
  echo "-- vep-platform: escolas, módulos, turmas, entregas e progressão. Gerado por scripts/sql-producao.sh em $(date +%F)."
  echo "-- Rodar UMA vez, DEPOIS do producao-ministerios.sql e ANTES do merge. Se der erro, nada é aplicado."
  echo; echo "begin;"; echo; echo "$GRANTS"
  for m in supabase/migrations/20261230*.sql; do echo; echo "-- ===== $(basename "$m") ====="; cat "$m"; done
  echo; echo "$GRANTS"; echo; echo "commit;"
  echo "notify pgrst, 'reload schema';"
} > "$OUT/producao-escolas.sql"

{
  echo "-- vep-platform: ligações entre evento, célula, escola e ministério. Gerado por scripts/sql-producao.sh em $(date +%F)."
  echo "-- Rodar UMA vez, DEPOIS do producao-escolas.sql e ANTES do merge. Se der erro, nada é aplicado."
  echo; echo "begin;"; echo; echo "$GRANTS"
  for m in supabase/migrations/20261231*.sql; do echo; echo "-- ===== $(basename "$m") ====="; cat "$m"; done
  echo; echo "$GRANTS"; echo; echo "commit;"
  echo "notify pgrst, 'reload schema';"
} > "$OUT/producao-ligacoes.sql"

{
  echo "-- vep-platform: nome das células pela rede, alojamento, lotes e quem comprou. Gerado por scripts/sql-producao.sh em $(date +%F)."
  echo "-- Rodar UMA vez, DEPOIS do producao-ligacoes.sql e ANTES do merge. Se der erro, nada é aplicado."
  echo; echo "begin;"; echo; echo "$GRANTS"
  for m in supabase/migrations/20270101*.sql; do echo; echo "-- ===== $(basename "$m") ====="; cat "$m"; done
  echo; echo "$GRANTS"; echo; echo "commit;"
  echo "notify pgrst, 'reload schema';"
} > "$OUT/producao-ajustes.sql"

{
  echo "-- vep-platform: cor e imagem de evento, rede e escola, e presença na célula. Gerado por scripts/sql-producao.sh em $(date +%F)."
  echo "-- Rodar UMA vez, DEPOIS do producao-ajustes.sql e ANTES do merge. Se der erro, nada é aplicado."
  echo; echo "begin;"; echo; echo "$GRANTS"
  for m in supabase/migrations/20270102*.sql; do echo; echo "-- ===== $(basename "$m") ====="; cat "$m"; done
  echo; echo "$GRANTS"; echo; echo "commit;"
  echo "notify pgrst, 'reload schema';"
} > "$OUT/producao-identidade.sql"

{
  echo "-- vep-platform: DADOS FICTÍCIOS de todos os módulos, pra produção. Gerado por scripts/sql-producao.sh em $(date +%F)."
  echo "-- Rodar UMA vez DEPOIS do producao-identidade.sql. Pra apagar: supabase/scripts/remover-dados-ficticios.sql"
  echo; echo "begin;"
  echo; echo "-- ===== seeds/celulas.sql ====="; sed "s/'00000000-0000-0000-0000-000000000001'/$SEDE/g" supabase/seeds/celulas.sql
  # Power Camp antes da loja (a loja tem produto ligado ao evento)
  echo; echo "-- ===== scripts/power-camp-ficticio.sql ====="; sed -n '/^do \$\$/,/^end \$\$;/p' supabase/scripts/power-camp-ficticio.sql
  for f in loja ministerios_demo escolas_demo ligacoes_demo eventos_demo; do
    echo; echo "-- ===== seeds/$f.sql ====="; sed "s/'00000000-0000-0000-0000-000000000001'/$SEDE/g" "supabase/seeds/$f.sql"
  done
  echo; echo "$GRANTS"; echo; echo "commit;"
} > "$OUT/dados-ficticios-producao.sql"

echo "Gerados em $OUT: producao-dev.sql, producao-painel.sql, producao-central.sql, producao-modo-evento.sql, producao-celulas.sql, producao-ministerios.sql, producao-escolas.sql, producao-ligacoes.sql, producao-ajustes.sql, producao-identidade.sql, dados-ficticios-producao.sql"
