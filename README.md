# Twiggy Genie

Order food from any AI assistant, over MCP. Built for India AI Open Round 2 (AI Engineer · Build).

Three pieces in one Next.js app:
- **Twiggy Commerce API**: restaurants, menus, carts, orders and an order-status simulator.
- **Twiggy MCP server**: remote (Streamable HTTP) at `/mcp`, one bearer token per user.
- **Genie**: Twiggy's own web chat agent, using the same MCP tools.

**Live:** https://twiggy-genie-mauve.vercel.app

**Try it:** log in with `veg.demo@example.com` / `twiggy-demo-2026` (two more accounts under [Test logins](#test-logins)), or sign up with any email. For MCP clients and automated tests, get a token from `POST /api/eval/token` ([how](#getting-a-test-token)).


## Setup

```bash
npm install
cp .env.example .env        # fill in DATABASE_URL (Neon) and JWT_SECRET
npm run db:push             # create tables (or apply drizzle/*.sql)
npm run db:seed             # load data/restaurants.json and data/dishes.json (also runs before every build)
npm run dev
```

## Getting a test token

```bash
curl -X POST "$BASE_URL/api/eval/token" \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
# → {"token":"..."}  use it as: Authorization: Bearer <token> on /mcp
```

## Connecting an MCP client

MCP Inspector: `npx @modelcontextprotocol/inspector`, transport **Streamable HTTP**, URL `https://twiggy-genie-mauve.vercel.app/mcp`,
header `Authorization: Bearer <token>` (token from `/api/eval/token` above).

Claude Desktop (`claude_desktop_config.json`), through the `mcp-remote` bridge:

```json
{ "mcpServers": { "twiggy": { "command": "npx", "args": ["mcp-remote", "https://twiggy-genie-mauve.vercel.app/mcp",
  "--header", "Authorization: Bearer YOUR_TOKEN"] } } }
```

Tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

## Genie settings

`GROQ_API_KEY` is required. `GROQ_MODEL` (default `openai/gpt-oss-120b`) and `LLM_BASE_URL` can point it at another model or OpenAI-compatible provider.

## Test logins

Sign in at https://twiggy-genie-mauve.vercel.app with any of these. The password for all three is `twiggy-demo-2026`.

| Email | Profile | Try asking Genie |
|---|---|---|
| `veg.demo@example.com` | Veg, peanut allergy, Bengaluru, budget ₹300 | "something spicy with peanuts" (refuses peanuts, offers a safe dish) |
| `nonveg.demo@example.com` | Non-veg, no allergies, Mumbai, budget ₹600 | "chicken biryani for two" |
| `jain.demo@example.com` | Jain, gluten-free, Hyderabad, budget ₹400 | "a light lunch" (only Jain-friendly, gluten-free dishes) |

These are shared accounts. `npm run db:seed`, which runs on every deploy, recreates them and resets their password and profile.

## Feature status

| Item | Status |
|---|---|
| M1 Auth and profile | Signup, login and food profile, API and web screens |
| M2 Commerce API | Search with filters and ETA, menus, cart, preview/place/track/cancel, time-based status simulator. Seeded from the AccioJob dataset (120 restaurants, 3,000 dishes) |
| M3 MCP server | `/mcp`, Streamable HTTP (stateless, JSON responses), bearer token per user, 8 tools with typed input and output schemas. Tested with the official MCP client |
| M4 Genie agent | Web chat that calls the tools through an MCP client. The model never gets `place_order`: only the Confirm button or a typed "yes" to a preview places an order |
| M5 Guardrails in code | Diet, allergen, closed restaurant, ₹2,000 re-confirm and confirmation-id checks in `src/lib/commerce`. Unit tested |
| M6 Evals | `npm run eval` runs the sample requests against the live site and writes `eval/RESULTS.md`. All 40 sample requests run; results and the one failure we fixed are [below](#eval-results) |
| G1 Streaming tool trace | Replies stream as they are written, and each tool call shows its arguments and result |
| G2 Preference memory | Genie sees what you ordered in your last 3 orders |
| G3 Live order tracking | Status pushed over SSE to the order card and the chat |
| Bonus: voice ordering | Mic button in the Genie chat (browser speech recognition, Indian English) and replies read aloud, including order updates. A spoken "yes" confirms a preview exactly like a typed one, and above ₹2,000 you still have to say the amount. Speaker toggle to mute. Works in Chrome, Edge and Safari; elsewhere the mic is hidden. `src/app/voice.ts` |
| Bonus: Hinglish | Write in Hinglish and Genie replies in Hinglish (prompt rule; guardrails are unchanged) |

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

`npm test` runs unit tests plus commerce tests against an in-process Postgres (PGlite) loaded with the real dataset: diet and allergen traps, closed restaurants, the confirmation flow, the ₹2,000 rule and per-user isolation.

Set `ENFORCE_OPEN_HOURS=true` to also block orders outside a restaurant's `open_hours` (IST). By default only `is_open` decides, as the dataset README says.

## Eval results

Run `npm run eval` (set `LIMIT=25` for the minimum). It is resumable if the model rate limit stops it, and it fills in the table below.
Each request is one turn, so multi-turn edits are covered by unit tests, not by this score.

<!-- eval:start -->
| Metric | Value |
|---|---|
| Requests run | 40 of 40 |
| Task success | 40 (100%) |
| Constraint violations | 0 |
| Average tool calls | 1.3 |
| Average latency | 2.0 s |
| Average cost per request | $0.00107 (list price) |
<!-- eval:end -->

Per-request results are in [eval/RESULTS.md](eval/RESULTS.md) and [eval/results.json](eval/results.json).

**A failure we fixed.** The first full run scored 38 of 40. Both failures were "chicken biryani for two", for users in
Delhi (#15) and Pune (#29). The same request passed in Mumbai, Hyderabad and Chennai. The dataset has no chicken
biryani in Delhi or Pune, so every search came back empty and the model kept rephrasing it until it hit the 6-step
limit, then gave up without suggesting anything. Two changes in `src/lib/genie`: an empty search now tells the model
to try one broader search and then tell the user, and after the last tool step the model gets one call with no tools,
so it has to answer with what it found. After the change both requests pass: Genie says biryani isn't available and
offers other chicken dishes. A unit test in `tests/genie.test.ts` covers it. Only those two requests were re-run.

## AI usage log

| Date | Tool | What it helped with | What I checked or changed |
|---|---|---|---|
| 21 Dec | Claude | Day 1 scaffold: schema, auth helpers, eval token route | |
| 22 Dec | Claude | Commerce service, guardrails, status simulator, REST routes, unit tests | |
| 22 Dec | Claude | Dataset loader, opening hours, PGlite test harness | |
| 22 Dec | Claude | MCP server and tool schemas, MCP client tests | |
| 22 Dec | Claude | Genie agent loop, streaming chat API, web screens, agent tests | |
| 22 Dec | Claude | Eval script and scorer, preference memory | |
| 25 Dec | Claude Code | Ran the full eval; traced the "chicken biryani for two" failure to cities with no such dish; empty-search note and a final no-tools reply in the agent, with a test | |
| 25 Dec | Claude Code | Demo accounts created by the seed for the test logins, with a test | |
| 25 Dec | Claude Code | Voice ordering (Web Speech API, speech in and out) and `speakable()` with tests | |
| 26 Dec | Claude Code | Prompt fixes found in a live check: English unless the user writes Hinglish, Hinglish in English letters, always call preview_order before asking for yes | |
