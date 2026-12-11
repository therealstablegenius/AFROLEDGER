# Inspect AfroLedger before any deployment

1. Read `RELEASE-NOTES.md` for the decision, first-cohort use cases, and open gates.
2. Review `src/` for fixed-supply AFK and GDK, vesting, creator payouts, and human-verified claims.
3. Read `500-Development-Roadmap.md` for all 500 backlog items and the first ten priorities.
4. Open `cloudflare/README.md` for the Worker and private R2 deployment path.
5. From the package root, run `npm ci --include=dev`, then `npm test`.
   Run `node scripts/release-gates.cjs` to inspect the release decision.
   Exit code 1 is expected while the review evidence is incomplete.

## What you need to run the Koin pilot

| Need | What it covers |
| --- | --- |
| Cloudflare account, Worker, private R2, staging hostname and Access | Web endpoint and distribution of approved public-safe artifacts. |
| Base Sepolia RPC, funded test deployer, explorer and monitoring | Deploy and monitor the Solidity contracts. Arrange a backup RPC for reliability. |
| Separate AFK and GDK treasuries, guardian and ledger governor | Use independently controlled multisigs, secure key storage, signer replacement procedures and recovery drills. |
| Dedicated deed evidence registry and two or more enrolled human verifiers | Publish salted roots only. Keep documents and personal data in the private review backend. |
| Ratified allocation manifests and vesting schedules | Validate separately per coin, independently check hashes and wallets, and reconcile actual distribution. |
| Pilot merchants, creator agreements and reviewed reward criteria | Rehearse creator splits, refunds, duplicate-deed checks and disputes using synthetic information and test tokens. |
| Operational budget and review records | Independent audit, legal review, measured staged testnet, small opt-in cohort, support and incident ownership. |

## Suggested testnet contract order

1. Compile with Solidity 0.8.24 and OpenZeppelin 5.4.0. Verify creation-bytecode
   and runtime-bytecode reproducibility and archive the build settings.
2. Deploy AfroLedger using the registry governor multisig and independently
   verify the registry address. If using the same network for archival and
   deed use, deploy a separate EvidenceRegistry for good deeds.
3. Validate each ratified pilot allocation manifest with `scripts/manifest.cjs`.
   Deploy AFK and GDK to their separate treasuries, each with its own manifest hash.
4. Deploy and verify any vesting vault and AFK creator splitter with approved
   parameters. Use the approved agreements before any test payment.
5. Deploy the GDK reward contract with the deed registry, separate admin and
   guardian, quorum, and per-recipient limits. Enroll human signers and prefund
   the contract with existing test GDK. Test revocation, pause, replay and recovery.
6. Register reviewed component versions with AfroLedger. Wire the staging
   Worker to the verified addresses and independently reconcile reported supply.

This inspection package has no deployer credentials or assigned wallet addresses.
The pilot caps each coin at 100,000 units. The final allocation, launch terms,
market liquidity, exchange listings and fiat on/off ramps are separate approvals.
Fixed supply gives predictable scarcity. Sustainable value depends on repeat use,
adequate liquidity, trust and real demand. No price or outcome is assured.

Use [BASE-SEPOLIA-PREFLIGHT.md](BASE-SEPOLIA-PREFLIGHT.md) to generate both
unsigned coin deployment transactions and independently check their receipts.

Run `npm run rehearse:sepolia` for the complete local rehearsal, or open
[DEPLOY.md](DEPLOY.md) for the new ledger, synthetic roster and deed commands.
