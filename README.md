# Twiggy Genie

Order food from any AI assistant, over MCP. Built for India AI Open Round 2 (AI Engineer · Build).

Three pieces in one Next.js app:
- **Twiggy Commerce API**: restaurants, menus, carts, orders and an order-status simulator.
- **Twiggy MCP server**: remote (Streamable HTTP) at `/mcp`, one bearer token per user.
- **Genie**: Twiggy's own web chat agent, using the same MCP tools.

## Setup

```bash
npm install
cp .env.example .env        # fill in DATABASE_URL (Neon) and JWT_SECRET
npm run db:push             # create tables (or apply drizzle/*.sql)
npm run db:seed             # load data/restaurants.json and data/dishes.json
npm run dev
```

## Getting a test token

```bash
curl -X POST "$BASE_URL/api/eval/token" \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
# → {"token":"..."}  use it as: Authorization: Bearer <token> on /mcp
```

## Test logins

_Added once the live link is up._

## Feature status

| Item | Status |
|---|---|
| M1 Auth and profile | Signup, login, profile API done; web screens pending |
| M2 Commerce API | Schema done; search, ETA, carts, lifecycle pending |
| M3 MCP server | Pending |
| M4 Genie agent | Pending |
| M5 Guardrails in code | Pending |
| M6 Evals | Pending |
| G1 Streaming tool trace | Pending |
| G2 Preference memory | Pending |
| G3 Live order tracking | Pending |

## Eval results

_Added on day 5._

## AI usage log

| Date | Tool | What it helped with | What I checked or changed |
|---|---|---|---|
| 21 Dec | Claude | Day 1 scaffold: schema, auth helpers, eval token route | |
