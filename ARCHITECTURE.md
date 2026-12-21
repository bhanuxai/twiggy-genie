# Architecture

## Diagram

```
 Claude Desktop / Cursor / MCP Inspector        Genie web chat (Next.js page)
                 │                                         │
                 └──────── Bearer token ──► /mcp ◄─────────┘   (Genie is an MCP client too)
                                             │
                                    MCP tool handlers
                              (guardrails enforced here)
                                             │
                                   Commerce service layer
                                             │
                                     Neon Postgres
```

## Data model

`users` (profile: diet, allergens, default budget, address) · `restaurants` · `dishes` · `carts` (one per user) ·
`cart_items` · `confirmations` (preview_order → place_order) · `orders` · `order_items`. See `src/db/schema.ts`.

## Key decisions and trade-offs

- **One app on Vercel.** API, MCP server and Genie deploy together, so there is one live link to keep up until 31 Jan.
- **Order status is computed from time, not a background job.** Serverless functions can't run timers, so the
  status is derived from how long ago the order was placed. Same result, nothing to keep running.
- **Confirmation id lives in the database.** place_order checks the id exists, belongs to the user, is unexpired,
  unused, and matches a hash of the current cart. The model can't skip this, whatever the prompt says.
- **Restaurant descriptions are untrusted.** They are returned as data only and never treated as instructions.
