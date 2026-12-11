# Virtual Base Sepolia rehearsal

From the package root, run `npm ci --include=dev`, `npm test`, then
`npm run rehearse:sepolia`. The rehearsal starts an in-memory Ganache chain
with Base Sepolia's chain ID 84532. It makes zero public RPC requests and writes
no private roster or live deployment records.

The rehearsal verifies both 100,000-token genesis supplies and commitments,
registers AFK, GDK and the reward contract in AfroLedger, and checks a
synthetic roster record through evidence commitment and a two-verifier GDK
claim. It also checks duplicate roster rejection, idempotent commitment,
signature order, guardian pause and claim replay.

## Keep a local ledger open for interactive review

1. In one terminal, run `npm run ledger:up`. It binds to `127.0.0.1:8545`.
   These accounts are deterministic testing identities.
2. In another terminal, run `npm run deploy:local` and
   `npm run ledger:status`. The deployment command writes
   `deployments/local.json`. Use its `testRecipient` for sample intake.
3. Add a synthetic person with
   `npm run people:add -- --wallet TEST_RECIPIENT --name "Synthetic Example" --category archive-preservation`.
   Read the opaque person ID returned by the command.
4. After reviewing the synthetic evidence record, run
   `npm run deed:commit -- --person PERSON_ID --reviewed`.
   Only the salted evidence commitment is recorded. Use
   `npm run people:list` for status. The command omits names and salts.

Use only test wallets and synthetic data. The local roster is a restricted
file with no production identity or encryption integration. It is excluded
from the ZIP and must stay out of R2. Local chain state is ephemeral.
After a reset, old roster decisions may no longer be valid. Use a clean
working copy for a fresh exercise. If a process crashes while holding a
local lock, confirm it has stopped before removing its `.lock` file.

## Prepare public testnet transactions for a later review

The uploaded `deploy:sepolia` command name is supported as an alias for
the existing unsigned preparation and receipt-checking tool. Supply reviewed
AFK and GDK manifests as shown in [BASE-SEPOLIA-PREFLIGHT.md](BASE-SEPOLIA-PREFLIGHT.md).
The syntax `npm run deploy:sepolia -- AFK.json GDK.json` returns unsigned JSON.
No secret key input or broadcast path is included. The two example manifest
files are for inspection. The preflight rejects their reserved addresses.

Cloudflare caching, health checks, logging, and the private R2 setup from
the latest review remain available. See [cloudflare/README.md](cloudflare/README.md).
The virtual rehearsal is evidence for review. External audit, legal review,
final allocations and governance, and a public testnet rehearsal remain open.
