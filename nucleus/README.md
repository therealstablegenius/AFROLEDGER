# The Nucleus

AfroLedger's marketplace covers goods and services, NFTs and digital assets, and token trading. Members spend AfroKoin (AFK) and GodKoin (GDK) with Black-owned merchants. Agents pay per call over x402, and every receipt carries a deed memory.

The Nucleus is non-custodial. It never holds keys or balances, and it never executes orders for anyone. Payments go wallet to wallet on chain. It starts on Base Sepolia with test koins for the 25-member genesis group.

| Part | Where | What it does |
|---|---|---|
| Marketplace Worker | `src/worker.mjs`, `src/page.mjs` | Site, QR checkout, listings, intents, contract explainer, x402, MCP, live feed |
| Admin console | `src/admin.mjs`, `src/admin-page.mjs` at `/admin` | Roles, moderation, members, merchants, show, receipts, settings, audit log |
| Daily show | `daily-show/` | Axiom0 + Ollama write "AfroLedger Daily"; a steward approves before it airs |
| Venue | `venue/` | Optional Node service: REST/WebSocket/FIX order book, RFQ, intents, tax, PoR, MCP |
| Contracts | `../src/` | NucleusCheckout, AgentSpendVault, AgentRegistry, TaskEscrow, ComputeVoucher, ModelRoyaltySplitter, plus AfroMarket, PaymentStream, IntentSettlement, ProofOfReserves, ComplianceRegistry, AgentAccount |

Read [docs/NUCLEUS.md](../docs/NUCLEUS.md) for the full guide, including deployment, the admin roles and what stays gated.

## Commands (from `nucleus/`)

| Command | Does |
|---|---|
| `npm install` | Install pinned dependencies |
| `npm test` | Unit tests (Worker helpers, x402, MCP, explainer, admin, daily show) |
| `npm run dev` | Local Worker at http://127.0.0.1:8787 (needs Node 22+). Leaves out the Workers AI binding so no Cloudflare login is needed, and turns on `/__scheduled` for testing the autopilot |
| `npx wrangler d1 migrations apply afroledger-nucleus --local` | Local database tables |
| `node scripts/admin-smoke.mjs` | 51-step admin check against a local `wrangler dev` |
| `npm run autopilot:smoke` | 26-step check of the hands-off operators against local `npm run dev` |
| `npm run db:migrate` | Apply migrations to the live D1 database |
| `/deploy` (page) | Genesis deploy: create AfroKoin and GodKoin from your own MetaMask on Base Sepolia or Base mainnet, with on-chain checks and downloadable genesis files |
| `node nucleus/scripts/build-genesis-artifacts.cjs` | Rebuild the /deploy page bytecode after changing the coin contracts (run from the repo root) |
| `scripts/go-live.sh sepolia\|mainnet AFK GDK PAY_TO` | Point the marketplace at deployed coins and redeploy; `DRY_RUN=1` previews, the `.before-switch.bak` file undoes |
| `npm run deploy` | Deploy to nucleus.afroledger.org |
| `npm run show` | Write today's AfroLedger Daily |

For local dev, create `.dev.vars` (git-ignored):

```
STEWARD_TOKEN=pick-a-long-random-local-token
X402_PAY_TO=0xYourTestTreasuryWallet
PUBLIC_ORIGIN=http://127.0.0.1:8787
```
