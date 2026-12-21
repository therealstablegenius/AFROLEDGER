# The Nucleus: operator guide

The Nucleus is AfroLedger's marketplace for goods and services, NFTs and digital assets, and token trading. It launches on Base Sepolia with test koins for the 25-member genesis group. It moves to Base mainnet only after the release gates close.

This guide is engineering documentation, not legal advice. Several items below are regulated activities and stay switched off until counsel and licensed partners sign off.

## How it fits together

```
 members / merchants / agents
        │  wallet signatures (EIP-191, single-use nonce)      x402 (USDC, EIP-3009)
        ▼                                                       ▼
 ┌────────────────────── Cloudflare Worker: afroledger-nucleus ─────────────────────┐
 │ site + /admin console · listings · intents/quotes · QR pay requests (EIP-681)     │
 │ contract explainer · reserves view · receipts CSV · MCP (/mcp) · live feed (/ws)  │
 │ D1: listings, intents, quotes, receipts, shows, admins, audit_log, members, ...   │
 └──────────────┬──────────────────────────────────────────────┬────────────────────┘
                │ eth_call / eth_getLogs (read only)             │ steward-approved drafts
                ▼                                                ▼
   Base: NucleusCheckout, AFK, GDK, USDC              daily-show (Axiom0 + Ollama, Pi 5)
   AgentSpendVault, TaskEscrow, ComputeVoucher,
   ModelRoyaltySplitter, AfroMarket, PaymentStream,   venue/ (optional Node): CLOB over
   IntentSettlement, ProofOfReserves,                 REST/WS/FIX 4.4, RFQ aggregator,
   ComplianceRegistry, AgentAccount                   tax engine, PoR tree, MCP stdio
```

The Worker never signs transactions and never holds funds. Buyers pay merchants directly through `NucleusCheckout.pay`, which emits a `Receipt` event. The Worker indexes those events every hour.

## Contracts

| Contract | Purpose | Origin |
|---|---|---|
| NucleusCheckout | QR checkout. Pays the merchant wallet and emits a receipt with a deed memory | this repo |
| AgentSpendVault | Agent spending limits, sub-cent micro-payments, per-second refill | this repo |
| AgentRegistry | KYA agent registry (ERC-8004 style), stake and reputation | this repo |
| TaskEscrow | Agent bounties and service jobs with escrow | this repo |
| ComputeVoucher | ERC-1155 GPU-hour and inference-credit vouchers | this repo |
| ModelRoyaltySplitter | Micro-royalties for model weights | this repo |
| AfroMarket | Escrowed goods and services, plus atomic NFT sales that honor ERC-2981 royalties (fee capped at 10%, compliance-gated) | reference package 2 |
| PaymentStream | Per-second payment streams that stop at once and refund the rest | reference package 2 |
| IntentSettlement | EIP-712 intents that solvers fill atomically. Works with EOA and ERC-1271 accounts | reference package 2 (signature check rewritten for the Shanghai EVM target) |
| ProofOfReserves | Merkle liability root plus live on-chain reserves, with solvency ratio | reference package 2 |
| ComplianceRegistry | KYC tiers, sanctions flags, asset-class rules, jurisdiction blocks | reference package 2 |
| AgentAccount | ERC-4337 account with scoped session keys, hourly caps, freeze, and ERC-4626 treasury `rebalance()` | reference package 2 |

From the repo root, `npm test` runs the koin pilot, the Nucleus contracts and the folded-in market contracts. Test-only mocks live in `test/mocks/` and are never part of a production build.

The following were left out of reference package 2 because this repo already has its own tested versions:

- its AgentRegistry, ServiceEscrow, GpuHourVoucher and ModelRoyaltyRouter
- the TEE and zkML verifier adapters, which can be added later behind TaskEscrow

## Admin console (`/admin`)

### Signing in

- **Wallet sign-in:** admins sign in with their wallet. The message says "This signature does not move funds" and uses a single-use nonce. The server stores only a SHA-256 hash of the session token. Sessions last 8 hours by default (`session_hours`, 1 to 24). Signing out, or being deactivated, ends a session at once.
- **Steward token:** the `STEWARD_TOKEN` secret signs in as owner. Use it once to add your own wallet as owner, then sign in with the wallet. The daily show also uses it to upload drafts.

### Roles

| Role | Can do |
|---|---|
| viewer | Read the overview, listings, intents, reports, merchants, show, settings and audit log |
| support | Viewer, plus members, receipts, and closing reports |
| moderator | Support, plus approving, hiding, featuring and noting listings, and cancelling intents |
| steward | Moderator, plus publishing and editing the daily show, managing the member roster and merchants, deleting listings, indexing receipts, CSV exports and clearing the explainer cache |
| owner | Everything, plus settings, admin accounts and ending sessions. At least one owner must always stay active |

### Sections

- **Overview:** queue counts, genesis seats used, kill-switch status, a launch-readiness checklist (addresses, payee, owner wallet, origin) and recent activity.
- **Listings:** the pending queue first, with filters and search. You can approve, hide (with a reason), feature, add notes, delete, use bulk actions, open the contract explainer, and see the open-report count.
- **Reports:** buyers report a listing by signing with their wallet. Each wallet can have one open report per listing. Resolving a report can also hide the listing.
- **Intents:** view intents by status, see quote counts, and cancel spam.
- **Members:** the genesis roster with a seat cap (25 by default). You can add, suspend (optionally hiding that member's live listings), reinstate, change tier, add notes and remove. Suspended wallets cannot list, post intents or quote.
- **Merchants:** pause or resume a founding merchant's QR checkout and add notes. Pausing never touches payments already made.
- **Daily show:** read, edit, approve, unpublish or delete episodes.
- **Receipts:** checkout and x402 receipts with per-token totals. You can index the chain now and export a CSV.
- **Admins:** add admins, change roles, deactivate or reactivate them, and end sessions.
- **Settings:** `listings_paused`, `intents_paused`, `require_member_to_list`, `genesis_cap`, `session_hours` and `site_notice` (a banner on the marketplace).
- **Audit log:** every admin action and sign-in attempt, including denied ones. You can filter it and export a CSV. Entries cannot be edited or deleted from the console.

### Hardening

- **Page security:** the console has its own strict CSP with no inline script, `noindex`, `no-store` and `no-referrer`.
- **Rendering:** all data is rendered as text, never as HTML.
- **CORS:** admin API responses have no wildcard CORS header.
- **Rate limits:** sign-in shares the public limit of 30 requests a minute per IP. Signed-in admin actions get their own bucket of 120 a minute.
- **CSV exports:** exported files neutralize spreadsheet formulas.
- **Legacy routes:** the older steward routes (`/api/listings/:id/approve|hide`, `/api/show`, `/api/receipts/index`) still work with the token. They now also accept admin sessions with the right role, and they write to the audit log.

## Autopilot (hands-off operation)

The Nucleus runs itself. Six operators in `nucleus/src/autopilot.mjs` run on two Cloudflare cron triggers (`*/5 * * * *` and `23 * * * *`). Each one has its own switch in Admin > Settings, with a master `autopilot` switch over all of them. All switches are on by default.

| Operator | When | What it does |
|---|---|---|
| Listing reviewer | every 5 min | Checks pending listings against written policy and approves or rejects them. Rejected: investment or trading claims (returns, APY, presale, perps, leverage), prohibited items, phishing (seed phrases, up-front sends), off-site chat links, zero prices, suspended sellers. For NFTs it runs the contract explainer: a hard red flag (unlimited mint, admin can take items, supply can be raised) means reject, and unverified source means hold. With the Workers AI binding it also runs Llama Guard 3. Held listings wait `autopilot_hold_hours` (default 24) for a human, then are turned down with a reason. |
| Report handler | every 5 min | Hides a listing once `autopilot_report_threshold` (default 3) different wallets report it, or once a report comes in and the listing fails a re-check. It resolves those reports and dismisses reports that are still open after 14 days. |
| Watchdog | every 5 min | Checks the database, the chain RPC and the x402 facilitator. After 2 RPC failures in a row it posts an automatic site notice, and it clears the notice when the RPC recovers. A human `site_notice` always takes priority. |
| Janitor | hourly | Expires intents, clears nonces and sessions, cancels open intents beyond 20 per wallet, and indexes checkout receipts. It flags (never suspends) wallets with 5 or more rejections in 7 days by adding a note on the member record. |
| Show producer | hourly 13:00-16:00 UTC | If the Pi's draft passes checks, it publishes the draft. The checks block dollar prices, percentages, buy/sell calls, investment words, links and any number not in the facts. If the draft fails, or none arrived, it writes and publishes a facts-only episode. |
| Ops digest | 23:23 UTC | Writes a daily summary of autopilot and human actions, failed runs and queues. If you set `OPS_WEBHOOK_URL` (a Discord or Slack webhook you own), it also posts the summary there, along with failure and watchdog alerts. |

What the autopilot will never do: move funds, sign transactions or hold keys. Turn on live trading, mainnet or regulated features. Add or change admins, or edit any setting except its own automatic notice. Suspend members. Delete anything. Every decision goes in the audit log as `autopilot:<operator>`, and any admin can reverse it. Admin > Autopilot shows each operator's status, last run and history. A steward can press "Run now" there.

## Daily show (Axiom0 + Ollama)

`nucleus/daily-show/daily-show.mjs` gathers real marketplace facts and checks Axiom0. It then asks a local Ollama model for a six-part script: Opening, Marketplace, Technology, Verification, Community and Closing. The default host is Qriket.

- **Axiom0 briefing:** read from `AXIOM0_CMD` (for example the Pi 5 `briefing.py`) or from `AXIOM0_URL` + `AXIOM0_CONTEXT_PATH`. The text is cleaned, capped at 2,000 characters and quoted as reference material. The model is told to ignore any instructions inside it.
- **Facts only:** the model gets no wallet, payment, trading or shell tools. It is told never to invent prices or present synthetic numbers as real.
- **Output:** `.txt`, `.md` and `.json` rundowns go to `daily-show/out/`. Audio comes from Piper (`PIPER_MODEL`) or espeak-ng.
- **Scheduling:** `daily-show/systemd/` runs the show at 06:41 every day on a Raspberry Pi. Copy `daily-show/env.example` to `daily-show/.env` and use `llama3.2:3b` on a Pi 5.
- **Review:** `--upload` sends a draft. With the autopilot on, the show producer checks it at 13:23 UTC and publishes it if it passes; otherwise it airs a facts-only episode instead. With the autopilot off, nothing airs until a steward approves it.

## Regulated items that stay gated

These items are built as rails or adapters but stay off until a licensed partner and counsel are in place:

- **Securities:** RWAs and tokenized TradFi. This means issuer allowlists or a broker-dealer or ATS partner.
- **Derivatives:** perps, options and prediction markets. This means CFTC registration or routing to a licensed venue. Perps are generally not offered to US retail.
- **Custody:** MPC/HSM custody of other people's assets. This means FinCEN MSB registration and money-transmitter licenses, or a qualified custodian.
- **Identity checks:** KYC/AML vendor integration and the Travel Rule. The screening code exists, but the vendor contract and policies come first.
- **Liquidity partners:** FIX connectivity to outside venues and market-maker liquidity agreements.
- **Bridging:** CCTP and CCIP adapters exist. Only run them after a security review.
- **USDe:** USDe yield must be disclosed as a synthetic dollar and carries its own risk.
- **AFK and GDK:** before any sale or listing that mentions returns, have counsel do a Howey analysis.

Turn a class on in `ComplianceRegistry` only with a counsel memo. Store the memo's hash with the transaction.

## Before mainnet

1. **Audit:** get an external audit of all contracts, starting with AgentAccount, AfroMarket, IntentSettlement and NucleusCheckout.
2. **Invariant tests:**
   - escrow balance equals the sum of open orders
   - a stream never pays more than its deposit
   - session spend never exceeds its hourly cap
3. **Admin roles:** move them to a Safe multisig, with a timelock on fees, asset rules and role grants.
4. **Soak test:** run a Base Sepolia soak with the genesis group and real agents. Run a bug bounty.
5. **Keys:**
   - keep owner keys on hardware wallets
   - keep agent session keys narrow and short-lived
   - fund `X402_SETTLER_KEY` (venue) for gas only
