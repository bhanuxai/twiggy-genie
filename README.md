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
| M2 Commerce API | Search with filters and ETA, menus, cart, preview/place/track/cancel, time-based status simulator. Waiting on dataset to seed |
| M3 MCP server | Pending |
| M4 Genie agent | Pending |
| M5 Guardrails in code | Diet, allergen, closed restaurant, ₹2,000 re-confirm and confirmation-id checks in `src/lib/commerce`. Unit tested |
| M6 Evals | Pending |
| G1 Streaming tool trace | Pending |
| G2 Preference memory | Pending |
| G3 Live order tracking | Pending |

## REST API

All need `Authorization: Bearer <token>` (or the login cookie).

| Method | Path | What it does |
|---|---|---|
| GET | `/api/restaurants?query=&cuisine=&veg_only=&max_price=&min_rating=&max_eta_minutes=&max_spice=&city=` | Restaurants with dishes that fit the filters and your diet and allergens |
| GET | `/api/restaurants/:id/menu` | Menu, each dish marked `allowed_for_you` |
| GET / POST / DELETE | `/api/cart` | View, set a dish quantity (`dish_id`, `quantity`, `replace_cart`), clear |
| POST | `/api/orders/preview` | Cart summary plus a `confirmation_id` valid for 10 minutes |
| POST | `/api/orders` | Place with `confirmation_id` (and `confirm_high_value` above ₹2,000) |
| GET | `/api/orders/:id` | Status: PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED |
| POST | `/api/orders/:id/cancel` | Cancel before the rider picks it up |

## Tests

`npm test` runs the guardrail and status unit tests.

## Eval results

_Added on day 5._

## AI usage log

| Date | Tool | What it helped with | What I checked or changed |
|---|---|---|---|
| 21 Dec | Claude | Day 1 scaffold: schema, auth helpers, eval token route | |
| 22 Dec | Claude | Commerce service, guardrails, status simulator, REST routes, unit tests | |
