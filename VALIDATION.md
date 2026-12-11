# Local validation

- Six current pilot tests passed, covering fixed caps and vesting, verifier
  quorum and rolling budgets, creator accounting, cultural-deed commitments,
  and revision-bound release evidence.
- Four Cloudflare Worker tests passed using mocked R2, RPC, and Cache API bindings.
- Wrangler dry-run built the Worker and listed the `KOIN_ARTIFACTS` R2 binding.
  The release artifact seeded successfully in local R2. The workspace blocked
  the local preview server at network-interface discovery, so live end-to-end
  R2 routing remains for staging verification.
- The five frozen v1.3 Solidity sources compiled, and the fourteen archived
  policy checks passed on untouched source. The original Foundry suite was not
  rerun.
- The release gate checker correctly returned exit code 1 with all five gates open.
- No Cloudflare resources or blockchain contracts were deployed.
- The current replay uses a local EVM configured with chain ID 84532. It mined
  both unsigned deployment plans and verified the creation receipts, initial
  treasury balances, manifest hashes, and fixed supplies. Placeholder addresses
  and swapped manifests were rejected. No public testnet transactions were sent.

- A separate clean directory passed bare `npm ci && npm test` on Node 24.24.0
  and npm 11.21.3, without `NODE_PATH`. All six root tests passed. The lockfile
  already installs the exact versions. Use `npm ci --include=dev` if local npm
  defaults omit development dependencies. Ganache used its JavaScript fallback
  for the unavailable native WebSocket binary on this test host.
- Wrangler 4.173.1 dry-run passed with the pinned compatibility date, logging
  configuration, and R2 binding. Cache and log behavior were tested locally with
  mocks. Remote staging remains open.

## Merged virtual rehearsal

Clean installation, all six root tests, and all four Worker tests passed with
the uploaded package's dependency versions. The complete in-memory run used
chain ID 84532, verified both 100,000-token deployments, registered all three
components, and paid exactly 10 test GDK after the synthetic deed approval.
Unsorted signatures, duplicate intake, paused payout, and replay were rejected.
Repeated commitment was idempotent. The checked report is `rehearsal-results.json`;
its revision matches the release-gates record.

Separately, the loopback CLI chain, local deployment, synthetic roster creation,
commit and repeated commit, and status commands passed. The ZIP includes
neither the uploaded local deployment snapshot nor roster data. No transactions
were sent to public Base Sepolia, and no Cloudflare resources were changed.
