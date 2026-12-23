# Architecture

## Diagram

```
 Claude Desktop / Cursor / MCP Inspector          Browser (Next.js pages)
                 │                                   │              │
          HTTPS + bearer token                  /api/chat      REST (browse, cart,
                 ▼                                   ▼          confirm, tracking SSE)
             /mcp route                     Genie agent ── LLM (Groq)     │
                 │                                   │                    │
                 │                      MCP client, in-memory transport   │
                 ▼                                   ▼                    │
          Twiggy MCP server: the same 8 tools, built per user             │
                                   │                                      │
                                   ▼                                      ▼
                        Commerce service layer (guardrails enforced here)
                                              │
                                        Neon Postgres
```

Genie uses the same MCP server code as outside clients, connected in memory instead of over HTTP. That saves a
network round trip and a second function call on every tool use.

## Data model

All money is whole rupees. Source of truth: `src/db/schema.ts`, migrations in `drizzle/`.

| Table | Key columns | Notes |
|---|---|---|
| `users` | id, email (unique), password_hash (null for eval users), city, lat/lng, diet (veg, jain, eggetarian, nonveg), allergens[], default_budget | One row per person. Eval users come from `POST /api/eval/token` and have no password |
| `restaurants` | id (R001…), name, city, cuisine, lat/lng, rating, open_hours, price_band, is_open, description | `description` is untrusted text from the dataset |
| `dishes` | id (D0001…), restaurant_id → restaurants, price, is_veg, has_egg, is_jain, spice_level 0–5, allergens[], prep_minutes, rating | `veg_type` from the dataset becomes is_veg / has_egg |
| `carts` | user_id (PK) → users, restaurant_id | One open cart per user, one restaurant per cart |
| `cart_items` | (user_id, dish_id) PK, quantity | Quantity 0 deletes the row |
| `confirmations` | id, user_id → users, cart_hash, total, expires_at, used_at | Written by `preview_order`, claimed once by `place_order` |
| `orders` | id, user_id → users, restaurant_id, total, prep_minutes, eta_minutes, placed_at, cancelled_at | Status is not stored: it is worked out from placed_at |
| `order_items` | (order_id, dish_id) PK, quantity, unit_price | Price is copied at order time |

Every cart, confirmation and order query filters by the caller's `user_id`, so one user can never read or change another's.

## Key decisions and trade-offs

- **One app on Vercel.** API, MCP server and Genie deploy together, so there is one live link to keep up until 31 Jan.
- **Order status is computed from time, not a background job.** Serverless functions can't run timers, so the
  status is derived from how long ago the order was placed. Same result, nothing to keep running.
- **Confirmation id lives in the database.** place_order checks the id exists, belongs to the user, is unexpired,
  unused, and matches a hash of the current cart. The model can't skip this, whatever the prompt says.
- **Restaurant descriptions are untrusted.** They are returned as data only and never treated as instructions.
- **Who can place an order in Genie.** The model is never given `place_order`. The app calls it only after the
  Confirm button or a plain typed "yes" to a preview, and above ₹2,000 the user must repeat the amount or tick a box.
- **Allergen words are normalised** ("nuts", "milk", "wheat") before matching, at every check.
- **Tracking uses SSE** that reconnects every 50 seconds, because a serverless request has a time limit.

## How Genie decides to ask or act

- **Ask:** when a request has nothing to search on (no dish, cuisine, mood or budget, e.g. "something nice"), or refers to a cart that doesn't exist ("make it two" with an empty cart), Genie asks one short question.
- **Act, safely:** searching, reading menus and changing the cart are reversible, so Genie does them without asking. Every add is re-checked in code against diet and allergens.
- **Always ask before the irreversible step:** placing an order. Genie can only reach `preview_order`; the app places the order after the Confirm button or a plain typed "yes", and above ₹2,000 the user must repeat the amount.

## Why the confirmation id lives in code

A prompt rule ("ask before ordering") can be talked around by the user, by a restaurant description, or by a model mistake.
The confirmation id is a database row the server checks: it must belong to this user, be unused, be less than 10 minutes old,
and match a hash of the exact cart that was previewed. If any of that fails, `place_order` refuses, whoever called it.

