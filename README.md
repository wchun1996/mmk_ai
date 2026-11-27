# Max: MMK Industries AI Assistant

AI chat assistant for MMK Industries (https://www.mmkind.com.my). It answers customer questions in English, Bahasa Malaysia or Chinese, searches the live product catalogue, estimates delivery fees, and hands customers over to WhatsApp.

**Stack:** Next.js 15 (App Router) + Tailwind v4 + OpenAI GPT (`gpt-6-luna`) through the Responses API, called with the official `openai` SDK. The UI and the AI backend (`/api/chat`) are one app, so the OpenAI API key stays on the server.

## How it works

```
Browser (ChatBox)  ──POST /api/chat──▶  Next.js route handler
   ▲  NDJSON stream: text / status / products          │
   └───────────────────────────────────────────────────┤
                                                       ▼
                                       OpenAI GPT (Responses API, streaming tool loop)
                                         ├─ search_products      ─┐
                                         ├─ get_product_details   ├─▶ Firestore (mmk-industries)
                                         ├─ list_categories       │   products, settings/shippingFees
                                         └─ estimate_shipping    ─┘
```

- `src/lib/catalog.ts` reads the same public Firestore data the storefront reads, cached for 5 minutes. Disabled products are hidden, products with no price are treated as "Price on request", and "Others" is shown as "Promotions".
- `src/lib/tools.ts` defines the tools (Zod schemas, sent to the model as JSON Schema; they don't depend on any provider). Product search results go to the browser as product cards (with View / WhatsApp Enquire buttons).
- `src/lib/prompt.ts` is the system prompt: company facts, how buying works, tone and guardrails. Edit it to change the bot's behaviour.
- `src/app/api/chat/route.ts` validates input, applies a per-IP rate limit, and runs the streaming tool loop (up to 6 tool rounds). It uses low reasoning effort for quick replies and `store: false`, so OpenAI keeps no conversation state. The static instructions come first so OpenAI's automatic prompt caching can reuse them.
- The bot can't see orders. It sends customers to `/check-order-status` so no customer data leaves the storefront.

## Setup

```bash
cp .env.example .env.local   # then fill in OPENAI_API_KEY and FIREBASE_API_KEY
npm install
npm run dev                  # http://localhost:3000
```

`FIREBASE_API_KEY` is the web API key from `mmk_industries/src/firebase.js`.

## Add it to the storefront

1. Deploy this app (Vercel works, like the storefront) at `https://ai.mmkind.com.my`: add the domain in Vercel under Settings → Domains and create a DNS CNAME record `ai` → `cname.vercel-dns.com`. Set the env vars from `.env.example`, and set `EMBED_ALLOWED_ORIGINS` to the storefront's domains.
2. In `mmk_industries/public/index.html`, before `</body>`:

   ```html
   <script src="https://ai.mmkind.com.my/widget.js" defer></script>
   ```

This adds a navy chat button at the bottom right. It opens the assistant in a panel on desktop and full screen on phones. The language follows the storefront's i18next setting (`localStorage.i18nextLng`).

The standalone page at `/` also works on its own, for example as a link from WhatsApp or social bios. To try the launcher locally, open `/demo.html`.

## Production notes

- **Rate limit** is in memory (20 messages per 5 minutes per IP). On serverless with several instances, move it to a shared store (Upstash Redis or Firestore).
- **Model:** set it with `OPENAI_MODEL`. The default is `gpt-6-luna` (cheapest). `gpt-6.1-terra` and `gpt-6.2-sol` are smarter and cost more. `OPENAI_REASONING_EFFORT` defaults to `low`.
- **Cost control:** history is capped at 30 turns, messages at 2,000 characters, and each reply at 6 tool rounds.
