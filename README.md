# Actions Friends

**Actions Friends by KenuiWorks** — plataforma para gestão operacional de ações entre amigos.

> V1: divulgação pública, registro administrativo de vendas confirmadas manualmente via PIX, controle de números e publicação do resultado. Não há checkout nem integração automática de pagamentos.

## Stack
- Next.js (App Router) + React + TypeScript
- PostgreSQL
- Drizzle ORM
- Docker

## Requisitos
- Node.js 20+
- PostgreSQL 16+

## Desenvolvimento local
1. Copie `.env.example` para `.env.local` e configure `DATABASE_URL`.
2. Instale dependências: `npm install`.
3. Execute as migrations SQL em `db/migrations` na ordem numérica.
4. Inicie: `npm run dev`.

## Banco de dados
As migrations SQL são a fonte inicial de verdade do schema. A migration inicial cria ações, participantes, vendas, números, resultados e trilha de auditoria.

## Status de venda
- `pending`: aguardando confirmação do pagamento.
- `confirmed`: pagamento conferido; conta nos indicadores.
- `cancelled`: cancelada; números são liberados.

Na operação inicial, o administrador registra a venda após conferir o PIX. A aplicação deve executar a confirmação e alocação dos números em uma única transação.

## Segurança
Não exponha dados pessoais dos participantes na página pública. Configure autenticação administrativa antes de disponibilizar operações administrativas na internet.
