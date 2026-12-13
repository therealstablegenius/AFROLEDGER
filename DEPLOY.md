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
from the ZIP and must stay out of R2. The interactive local chain now uses an on-disk Ganache database.
For disposable or cycling hosts, set LEDGER_STATE_DIR to an absolute path on
an externally persistent volume, identically for every ledger command. It
holds .ledger-state/ganache, deployments/local.json, and data/people.json.
A database on an ephemeral host filesystem is still ephemeral.

**Migration gate:** do not stop an existing in-memory ledger until its exact
state is secured. An old manifest alone is not a chain-state backup. If no
compatible database backup exists, do not silently create a replacement chain
under the same addresses. For a purely synthetic, empty-roster rehearsal,
a separately approved fresh initialization is possible but is not continuity
of the prior chain. Keep the existing hourly recovery procedure until migration
and restart verification succeed.

For a new synthetic rehearsal on a verified persistent volume, run ledger:up
and deploy:local once, then ledger:status. Record chain ID, contract addresses,
block hash, total supplies, reward reserve and roster count. Stop gracefully,
restart ledger:up (not deploy:local), and compare all saved values and the
recorded block hash. A changed balance may be a legitimate transaction; reconcile
with actual receipts rather than resetting it. The startup guard rejects missing
contract code when an existing manifest is present, and deploy:local rejects
existing records or a non-pristine deployer account.

Use a persistent host supervisor with restart-on-failure. Preserve the database,
manifest and roster together in an encrypted, access-controlled, host-independent
backup while the chain and roster writers are stopped or quiesced. Never publish
the database or roster. Keep routine recovery logs locally, send a daily summary,
and immediately escalate failed recovery or unexplained integrity differences.
The reporting policy must be configured in the actual recovery controller; this
repository change does not modify that controller. If a process crashes while holding a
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
