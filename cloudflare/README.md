# Cloudflare deployment package

This folder contains a review Worker with a private R2 binding. It serves a
release checklist, roadmap and read-only Base Sepolia supply endpoint.
A Cloudflare deployment creates an application endpoint. It does not deploy
Solidity contracts or operate a blockchain validator.

## Inspect locally

Use Node.js 22 or later. From this folder:

```sh
npm ci
npm test
npm run dry-run
npm run dev
```

Open the local address printed by Wrangler and try `/health`, `/api/supply`,
and `/artifacts/release.json`. Local R2 is empty initially. To seed local data
with the preview stopped:

```sh
npx wrangler r2 object put afroledger-koin-artifacts/release.json --file public-artifacts/release.json --local
npx wrangler r2 object put afroledger-koin-artifacts/roadmap.md --file public-artifacts/roadmap.md --local
```

## After inspection and approval

1. Use a Cloudflare account with Workers and R2 enabled. Sign in with
   `npx wrangler login`. Create the bucket with
   `npx wrangler r2 bucket create afroledger-koin-artifacts`. If you use a
   different bucket name, change both `wrangler.toml` and upload commands.
2. Keep the bucket's public development URL disabled. Upload only reviewed
   public-safe files using the two object commands above with `--remote`
   instead of `--local`. The Worker exposes only the two specified keys.
   Never upload keys, subscriber lists, ancestry evidence, genomic records,
   contracts under negotiation, or private review documents here.
3. Create a dedicated staging hostname in a Cloudflare-managed zone and
   set up Cloudflare Access there before inviting testers. Add the hostname
   as a Worker custom-domain route in `wrangler.toml`. This package defaults
   both `workers_dev` and `preview_urls` to false.
4. When reviewed Base Sepolia contracts are deployed, set their verified
   addresses in `AFK_ADDRESS` and `GDK_ADDRESS`. Set a read-only RPC
   endpoint with `npx wrangler secret put BASE_RPC_URL` through the
   authenticated Cloudflare flow once the Worker exists. An absent RPC or
   address leaves the supply view in preview mode.
5. Deploy with `npx wrangler deploy` only after approval. Verify the R2
   artifact and health route on the staging hostname, test unauthorized
   access, and compare reported supply to the verified explorer and contract.
   The Worker intentionally rejects a wrong-chain RPC and validates the
   returned encoding. It trusts the configured RPC and does not certify it.
6. Keep custody, signatures, scheduled roles and funds outside Cloudflare.
   This Worker has no privileged RPC, wallet keys, funding actions or
   issuance routes. Its pilot configuration accepts only Base Sepolia.

Sources:
- https://developers.cloudflare.com/r2/get-started/workers-api/
- https://developers.cloudflare.com/workers/wrangler/commands/r2/
- https://docs.base.org/base-chain/api-reference/ethereum-json-rpc-api/eth_chainId

## Staging access, logging and freshness

Use Cloudflare Access for the whole staging hostname. Browser clients should make
same-origin requests. This Worker sends no CORS allowance. Configure Access before
enabling a route and verify with a signed-out request. Keep workers.dev and preview
URLs disabled. No per-client request limit is implemented in the Worker. Before any
public rollout, review your provider quotas and enable a Cloudflare edge rate-limit
rule scoped to the staging hostname and `GET /api/supply`, then test an expected
client and a burst. Availability of edge rate-limiting features depends on your plan.
Do not route around the public-access and rate-limit review.

Successful supply responses are cached for 45 seconds in the Cloudflare Cache API
within each serving data center. Query parameters do not create new cache entries.
Changes to chain, RPC configuration or addresses use a different cache key. Responses
carry `Age`, `X-Supply-Checked-At`, and `X-Supply-Cache`. Browser caching is disabled.
Configuration previews and failures are uncached. Concurrent cold misses can still
reach the upstream RPC. Tests with unit mocks provide deterministic Cache API checks.

Health reports the presence of both expected R2 objects. Worker Logs records
structured operation and failure codes only. The Worker does not log RPC URLs,
headers, raw exceptions, contract addresses, request contents, or secrets.
Check provider-side and account-level logging settings separately if needed.
