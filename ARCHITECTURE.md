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

`users` (profile: diet, allergens, default budget, address) · `restaurants` · `dishes` · `carts` (one per user) ·
`cart_items` · `confirmations` (preview_order → place_order) · `orders` · `order_items`. See `src/db/schema.ts`.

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
