# बही-खाता (Bahi-Khata)

**Local-first personal & shared expense tracking powered by your own LLM.**  
Message **मुनीम जी** like you would on WhatsApp, drop a receipt photo, or import a bank CSV — all stored privately in SQLite on your own machine with zero cloud AI keys required.

![Next.js](https://img.shields.io/badge/Next.js-16-0f4c3a?style=flat-square)
![Prisma](https://img.shields.io/badge/SQLite-Prisma_6-1f6b50?style=flat-square)
![Ollama](https://img.shields.io/badge/Local_AI-Ollama-c06c3b?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-5d6560?style=flat-square)

![बही-खाता walkthrough demo](docs/screenshots/demo.gif)

### Screenshots

| Landing Page | मुनीम जी Chat (Ollama `gemma4:e4b`) | Overview |
| :---: | :---: | :---: |
| ![Landing page](docs/screenshots/01-landing.png) | ![मुनीम जी chat](docs/screenshots/02-munim-chat.png) | ![Overview dashboard](docs/screenshots/03-overview.png) |

---

## Features

- **Chat-first logging (मुनीम जी)**: Type naturally (*"Dinner was ₹1,250"*, *"BigBasket ₹890, I paid"*) or tap the mic to speak. In shared spaces, मुनीम जी asks who paid with quick-tap buttons instead of guessing.
- **Budget & spending Q&A**: Ask *"How much is left in our budget?"* or *"Who paid the most this month?"* and get answers calculated straight from your local database.
- **Receipt & CSV capture**: Drop a receipt image to extract merchant, total, date, and line items with local vision AI (review before saving), attach PDFs, or bulk-import bank CSV/TSV files.
- **Shared Spaces & smart splits**: Separate personal spending, family/home budgets, flatmates, and group trips with automatic split math and one-click settle up.
- **Guided fresh start**: First visit opens a 2-step setup wizard where you enter your name, phone number, budget, and family members — no hardcoded accounts needed.
- **100% private & local**: Runs on SQLite (`prisma/dev.db`) and your local [Ollama](https://ollama.com) instance. Works with any installed Ollama model (plus a built-in fallback parser if Ollama isn't running).
- **WhatsApp-ready webhook**: Includes `/api/webhooks/whatsapp` (Meta Cloud API verification + message handler) backed by the exact same AI pipeline as the web chat.

---

## Quick Start (Plug & Play)

### Prerequisites

- **Node.js 20+** ([nodejs.org](https://nodejs.org))
- **[Ollama](https://ollama.com)** *(recommended for AI chat & receipt scanning)*

### 1. Install & pull a local model

After installing Ollama, pick a model that fits your laptop's RAM:

| Hardware | Command | Notes |
| --- | --- | --- |
| **8 GB RAM** | `ollama pull gemma4:e2b` | Fast, compact, supports chat + receipt images |
| **16 GB+ RAM (recommended)** | `ollama pull gemma4:e4b` | Best accuracy for multi-turn chat & receipt vision |
| **Any other Ollama model** | `ollama pull llama3.2` | Chat works automatically; receipt images need a vision model |

> You don't have to edit any config if you pick a different model — **बही-खाता** automatically detects your installed Ollama models and lets you switch anytime in **Settings**.

### 2. Clone, set up & run

```bash
git clone https://github.com/anubhavlahoti/bahi-khata.git
cd bahi-khata
npm install
npm run setup
npm run dev
```

Open **[http://localhost:3000/app](http://localhost:3000/app)**.  
The **2-step setup wizard** will ask for:
1. Your name, WhatsApp/phone number *(optional)*, and email *(optional)*
2. Your first Space name, monthly budget (`₹`), and family/household members

Click **Start tracking** and message **मुनीम जी**!

> **Want to explore with sample data first?** Run `npm run db:seed` before opening `/app` (you can still wipe it anytime via **Settings → Start fresh setup**).

---

## Available Scripts

| Command | What it does |
| --- | --- |
| `npm run setup` | Creates `.env` from `.env.example`, prepares `public/uploads/`, pushes SQLite schema, and checks Ollama |
| `npm run dev` | Starts the app in development mode at `http://localhost:3000` |
| `npm run build` | Builds the production bundle |
| `npm run start` | Runs the production server (`http://localhost:3000`) |
| `npm run db:seed` | Seeds optional sample spaces (`Home expenses`, `My spending`, `Goa trip`) |
| `npm run db:push` | Syncs Prisma schema changes to SQLite |
| `npm run db:studio` | Opens Prisma Studio to browse your local SQLite database |

---

## Configuration (`.env`)

`npm run setup` automatically copies [`.env.example`](.env.example) to `.env`:

```env
DATABASE_URL="file:./dev.db"
OLLAMA_BASE_URL="http://127.0.0.1:11434"
OLLAMA_MODEL="gemma4:e4b"
WHATSAPP_VERIFY_TOKEN="bahi-khata-dev-verify-token"
```

You can also change the Ollama URL and active model directly inside the app under **Settings → Local LLM (Ollama)**.

---

## Connecting WhatsApp (Optional)

**बही-खाता** ships with a Meta WhatsApp Cloud API adapter at `/api/webhooks/whatsapp`:

1. Set these values in `.env`:
   ```env
   WHATSAPP_VERIFY_TOKEN="your-secret-verify-token"
   WHATSAPP_PHONE_NUMBER_ID="your-meta-phone-number-id"
   WHATSAPP_ACCESS_TOKEN="your-meta-access-token"
   ```
2. Expose your local server (e.g., via Cloudflare Tunnel or ngrok) and register `https://<your-domain>/api/webhooks/whatsapp` in your Meta App dashboard.
3. Add each family member's WhatsApp number in **Spaces → Members** (or **Settings → Your profile**) so incoming messages automatically map to the right person.

You can test the webhook locally anytime in **Settings → WhatsApp webhook** or with `curl`:

```bash
curl -X POST http://localhost:3000/api/webhooks/whatsapp \
  -H "Content-Type: application/json" \
  -d '{"from":"+919876543210","text":"Coffee was ₹240, I paid"}'
```

---

## Project Structure

```text
├── prisma/
│   ├── schema.prisma        # SQLite database models (Users, Spaces, Expenses, Splits, Chat, Drafts)
│   └── seed.ts              # Optional demo seed script
├── scripts/
│   └── setup.mjs            # Cross-platform plug-and-play setup script
├── src/
│   ├── app/
│   │   ├── page.tsx         # Landing page
│   │   ├── app/page.tsx     # Main web app (/app)
│   │   └── api/             # REST API + /api/webhooks/whatsapp
│   ├── components/          # Chat (मुनीम जी), Overview, Expenses, Spaces, Onboarding, Settings
│   └── lib/
│       ├── brand.ts         # Single-file brand/chat name configuration
│       ├── llm.ts           # Local Ollama chat + vision client + fallback parser
│       ├── expense-service.ts # Shared conversational expense engine (web + WhatsApp)
│       ├── balances.ts      # Debt simplification ("who owes whom")
│       └── csv.ts           # CSV/TSV parser & exporter
└── .env.example             # Environment variable template
```

---

## Troubleshooting

- **Ollama shows "Offline" in Settings**  
  Make sure Ollama is running (`ollama serve` or open the Ollama desktop app). You can verify in a terminal with `ollama list`. If you use a custom port/host, update **Settings → Ollama Base URL**.
- **No response or slow first reply**  
  The very first message loads the model into memory (10–15s on laptops). Subsequent messages are much faster. Try `ollama pull gemma4:e2b` if you want snappier responses on 8 GB RAM machines.
- **SQLite `readonly database` error after replacing `dev.db`**  
  Stop the running `npm run dev` / `npm run start` process before deleting or replacing `prisma/dev.db`, then restart the server so Prisma opens the new file handle.
- **Voice input button shows unsupported**  
  Browser Speech Recognition works best in Chrome, Edge, or Safari.
- **Personal data privacy**  
  `.env`, `prisma/*.db`, and uploaded receipt images inside `public/uploads/` are all git-ignored by default so your financial data stays strictly on your machine.

---

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for quick guidelines.

## License

[MIT](LICENSE)
