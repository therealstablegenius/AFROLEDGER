# AfroLedger independent onboarding pilot

New dedicated Worker, separate from news, OAuth and token supply Workers. No ChatGPT authentication.
Wallet control is verified using a short-lived single-use EIP-191 personal-sign message (EOA only); the user holds keys. Wallet is the account credential. Optional contact email is unverified. No token purchase, mint, transfer or redemption. Registration is not proof of ancestry, legal identity or eligibility.

## Deployment gates
1. Install dependencies with npm install; run npm test and npm run check after supplying the actual D1 ID. Use a separate staging D1 and staging origin before production. Review wallet-browser compatibility and account recovery.
2. Create D1 via npx wrangler d1 create afroledger-members; insert returned ID in wrangler.toml. Apply migrations using npx wrangler d1 migrations apply afroledger-members --remote. Verify database access is restricted. Choose a unique rate-limit namespace for the account; add WAF/bot protections, retention/deletion policy, backups, and operator access controls. No public member listing.
3. Set PUBLIC_ORIGIN to the actual origin. Deploy with exact routes /join-ledger and /join-ledger/* only, after verifying they do not conflict. Do not route the entire site. Verify redirects, status, wallet signup/login, duplicate and replay cases, program choices, logout, and support queue.
4. In the actual public AfroBook/AfroLedger site source, replace the Join, sign-in, registration, church and GodKoin entry buttons with https://afroledger.org/join-ledger (or #registration on that page). Inspect the entire public nav and auth routes. Remove old OAuth redirects only after establishing that existing accounts are not locked out; preserve an explicitly separate legacy migration route if required. This repository does not contain the main site's auth source.
5. Support requests are stored in D1 and require an operator to monitor them using restricted Cloudflare access. Optional email is unverified; never treat it as identity. Implement an authenticated operator portal, notification delivery, account recovery and an accessible assisted wallet process before public rollout.

## Smart contract bridge
Use a separate EvidenceRegistry instance for membership on Base Sepolia; do not reuse the deed reward registry. Independently verify applicants, record approval, generate an opaque random 32-byte root (never hash guessable personal data), and have an authorized human attestor commit it. Confirm the transaction and exact registry address, decision ID and root. Insert those into attestations for the correct member/program only after independent review. Set MEMBERSHIP_REGISTRY to the reviewed registry and BASE_RPC_URL as a Worker secret. The profile reads EvidenceRegistry.valid(id,root) on the configured testnet, including revocations; no public member/wallet mapping is written to chain by this Worker. The registry attests an opaque decision, not that a wallet or person has a legal entitlement. SQL is not directly accessible by contracts; reviewed attestation is the bridge. No automated signer or payouts.

## Protocols
The catalog and participation records are research-stage only. Evaluate NEAR for cross-chain agent execution, Bittensor for intelligence, Virtuals/Olas/Fetch.ai for agents, Render/Akash/io.net for compute and Venice for inference. No provider API, job scheduler, token purchases, custody or payments enabled. Use synthetic data, per-provider budget caps, permission scopes, independent human approval, signed job receipts and private data isolation before any adapter activation. No sensitive member data may be exported to providers.

## Existing accounts
Do not merge ChatGPT/AfroBook identities based on unverified email or matching name. Use an explicitly authenticated legacy account + signed wallet proof and operator review. Wallet loss requires a separate reviewed recovery design; do not bypass signatures.
