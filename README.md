# vep-platform

Plataforma multi-organização para igrejas (primeiro cliente: Vida e Paz Church): eventos com pagamento Asaas, check-in, células, escola de células, ministérios e loja.
Plano completo: documento "App Vida e Paz: arquitetura e roadmap".

## Stack

- Next.js 16 (App Router, PWA) + Tailwind
- Supabase (Postgres + Auth + RLS + Realtime)
- Asaas API v3 (PIX, cartão, boleto) com confirmação por webhook

## O que já existe (Fase 1, Power Camp)

- Banco multi-tenant (`supabase/migrations`): organizações (marca própria) > igrejas (sede e filiais), pessoas, vínculos, perfis e acessos, responsáveis; eventos, tipos de ingresso,
  lotes com virada automática (`lote_vigente`), preços, ônibus, quartos; pedidos genéricos (evento + loja), inscrições,
  autorização de menores, pagamentos, log de webhooks, check-ins idempotentes (fila offline).
- `POST /api/inscricoes`: inscrição pública de família inteira, tipo de ingresso pela idade, autorização obrigatória para
  menores, capacidade do ônibus, cobrança na Asaas (PIX com QR, cartão parcelado, boleto).
- `POST /api/webhooks/asaas`: única porta que marca pago. Valida token, grava todo evento, é idempotente e trata parcelas.
- `/e/[slug]`: página do evento com formulário mobile.
- `/pedido/[id]`: PIX copia e cola, atualiza sozinha e mostra o QR de cada participante quando o pagamento cai.

## Painel e app

- **`/painel`**: gestão. Um menu só com Pessoas, Células, Escola, Ministérios, Eventos, Loja, Financeiro e Configurações.
- **`/app`**: o dia a dia do membro (início, célula, escala, escola, perfil), com instalação no celular.
- Quem só tem o app cai no app depois do login; quem tem acesso de gestão cai no painel.

Login com e-mail e senha (Supabase Auth), ligado por `pessoas.auth_user_id`. Permissões em [docs/painel.md](docs/painel.md).

### Eventos no painel

- **Painel do evento:** confirmados, pendentes, check-ins, recebido bruto e líquido, ocupação dos ônibus, alerta de menores
  sem autorização, lista com busca e filtro, exportação CSV (abre no Excel).
- **Venda no balcão:** mesmo formulário da inscrição online, com PIX na tela (QR da Asaas), dinheiro ou maquininha.
  Dinheiro/maquininha confirma na hora e registra quem recebeu.
- **Importar planilha:** `.xlsx` ou `.csv`, mapeamento de colunas com sugestão automática pelos títulos, validação antes de
  gravar, detecção de duplicados (na planilha e no evento). Linha com valor pago entra paga; sem valor, pendente.
- **Check-in:** leitura de QR pela câmera ou busca por nome/final do CPF. A lista fica salva no aparelho e cada entrada vai
  para uma fila local que sobe quando a internet volta (idempotente). Bloqueia pendentes e pede confirmação para menor
  sem autorização.

Criar o primeiro acesso (os outros saem de Configurações, Acessos): crie o usuário no Supabase Auth e rode
`update pessoas set auth_user_id = '<uuid do auth>' where id = '<pessoa>'; select conceder_acesso('<pessoa>', '<igreja>', 'Administrador', true);`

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

- Recuperação de pagamento pendente via WhatsApp
