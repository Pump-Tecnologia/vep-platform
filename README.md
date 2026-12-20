# Ecossistema (nome do produto a definir)

Plataforma multi-organização para igrejas (primeiro cliente: Vida e Paz Church): eventos com pagamento Asaas, check-in, células, escola de células, ministérios e loja.
Plano completo: documento "App Vida e Paz: arquitetura e roadmap".

## Stack

- Next.js 16 (App Router, PWA) + Tailwind
- Supabase (Postgres + Auth + RLS + Realtime)
- Asaas API v3 (PIX, cartão, boleto) com confirmação por webhook

## O que já existe (Fase 1, Power Camp)

- Banco multi-tenant (`supabase/migrations`): organizações (marca própria) > igrejas (sede e filiais), pessoas, vínculos, papéis, responsáveis; eventos, tipos de ingresso,
  lotes com virada automática (`lote_vigente`), preços, ônibus, quartos; pedidos genéricos (evento + loja), inscrições,
  autorização de menores, pagamentos, log de webhooks, check-ins idempotentes (fila offline).
- `POST /api/inscricoes`: inscrição pública de família inteira, tipo de ingresso pela idade, autorização obrigatória para
  menores, capacidade do ônibus, cobrança na Asaas (PIX com QR, cartão parcelado, boleto).
- `POST /api/webhooks/asaas`: única porta que marca pago. Valida token, grava todo evento, é idempotente e trata parcelas.
- `/e/[slug]`: página do evento com formulário mobile.
- `/pedido/[id]`: PIX copia e cola, atualiza sozinha e mostra o QR de cada participante quando o pagamento cai.

## Rodando

```bash
cp .env.example .env.local   # preencher
npm install
npx supabase db push         # aplica migrations no projeto Supabase
npm run dev
```

No painel da Asaas, cadastre o webhook apontando para `https://<dominio>/api/webhooks/asaas`
com o mesmo token de `ASAAS_WEBHOOK_TOKEN` e os eventos de cobrança (PAYMENT_*).

`supabase/seed.sql` traz o Power Camp com **valores e datas de exemplo**: trocar pelos reais.

## Próximos passos

- Modo balcão (venda presencial com PIX na tela ou pagamento manual)
- Importação da planilha de vendas já feitas
- Painel da secretaria e check-in por QR com modo offline
- Recuperação de pagamento pendente via WhatsApp
