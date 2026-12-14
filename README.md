# AFROLEDGER
AfroLedger is a development platform for AfroKoin and GodKoin. After serving as secretary for the Mayor’s Commission on Reparations in Kansas City, Missouri, Howard “Cricket” Rice began developing AfroKoin to give businesses a way to fund reparations for Foundational Black Americans. AfroKoin is also designed for creator and merchant payments. GodKoin is for doing divine deeds—good deeds that please God. Its reward system is designed to recognize those acts of service after people verify them.

AfroLedger includes on-chain evidence verification, Solidity contracts, a virtual Base Sepolia rehearsal, and setup for a Cloudflare Worker and private R2 storage.

## Economic restoration framework

[Read the Economic Restoration page](docs/economic-restoration.html). This public-facing framework explains the $14.3 trillion historical benchmark, separate $1 trillion enterprise and restoration-asset objectives, and interactive scenario calculations. These are historical estimates and planning goals, not token collateral, current valuation or promised returns.

## AfroKoin genesis reference

AfroLedger sets a founding reference of $140 million per AFK: a $14 trillion reparations funding target divided by 100,000 planned AFK. At that benchmark, $1.40 corresponds to 0.00000001 AFK before fees. This reference is a planning measure. Live purchases, cash redemption and market prices are separate from the target. Assess progress through enterprise funds actually received, amounts distributed and household outcomes.

[How the $14 trillion benchmark is calculated](https://nucleus.afroledger.org/benchmark): about 40 million eligible descendants × about $350,000 average per-person wealth disparity ≈ $14 trillion (Darity and Mullen; their count of about 41 million gives $14.3 trillion). Each of the 100,000 AFK represents an equal share of this aspirational reparative objective, so 1 AFK is 1 in 100,000 and 0.00000001 AFK is 1 in 10 trillion. These shares are not prices, market values or promises of payment.

## Why Howard Rice is developing AfroKoin

After serving as secretary for the Mayor’s Commission on Reparations in Kansas City, Missouri, Howard “Cricket” Rice began developing AfroKoin to give businesses a way to fund reparations for Foundational Black Americans. Enterprise-funded reparations are the goal of this independent AfroLedger project. [About the Mayor’s Commission on Reparations](https://www.kcmo.gov/programs-initiatives/reparations).

## Why Howard Rice is developing GodKoin

GodKoin is for doing divine deeds, meaning good deeds that please God. Helping a neighbor, feeding someone who is hungry, or caring for someone who is sick are examples of the service Howard Rice wants GodKoin to recognize. In AfroLedger’s pilot design, people verify the act of service before a GodKoin reward can be claimed.

This package applies selected recommendations from both supplied strategy documents to
the existing AfroLedger Solidity design. It is a development build for local testing
and Base Sepolia rehearsal. There is no new chain, token deployment, fundraising,
liquidity pool, price support, or token distribution.

## Blockchain development approach

AfroLedger is built on Ethereum-compatible smart contracts. The development
approach is to move quickly through local rehearsals and Base Sepolia pilots for
creator payments, enterprise participation, and verified rewards.

## Developer allocation

The fixed-supply pilot reserves **1,300 AFK and 1,300 GDK** for founder and developer Howard “Cricket” Rice. Each coin has a 100,000-token supply, so the allocation is 1.3% per coin. During deployment, each token contract creates and funds its own immutable vesting vault with 1,300 tokens. The treasury receives the other 98,700. Use the reviewed beneficiary address and schedule in the founder row of each deployment manifest. The example files still use synthetic addresses.

## Implemented

- **Fixed supply and published allocation commitments.** Reuses the two independent
  ERC-20 launch-candidate contracts. Each has 100,000 units, 18 decimals, no continuing
  mint authority, and an immutable genesis manifest hash. This is a pilot configuration.
  The alternative 30-trillion AFK scenario remains undecided.
- **Vesting with a cliff.** KoinVesting releases prefunded units to one immutable
  beneficiary. Anyone can trigger release to that beneficiary. No release before the
  cliff, linear vesting with catch-up at the cliff, and a cap at the stated allocation.
  Fund exactly the allocation. Excess tokens sent to this vault have no recovery route.
- **Human-verified GDK rewards.** VerifiedGodKoinRewards checks that the specified
  evidence decision remains valid, recovers a quorum of distinct active signers from
  a recipient-bound EIP-712 message, and allows one paid claim per decision in that
  rewards contract. A signer cannot approve their own claim with the same address.
  Sort signatures in ascending recovered address order.
- **Treasury safeguards.** A separate guardian can pause and retire verifiers. Only
  the admin can resume or recover while paused, and recovered funds return to that
  admin. Use independent multisigs for these roles. Per-claim and rolling 24-hour
  limits are separate, and the window has room for at most 32 claims per recipient.
- **Transparent allocation planning.** The Base Sepolia manifest validator checks
  exact supply totals, governance address separation, and founder/investor
  cliff schedules, then emits the Keccak-256 hash of the exact JSON bytes. The example
  uses synthetic addresses and amounts. It is not a ratified allocation or deployment input.

## The Nucleus marketplace

`nucleus/` holds The Nucleus, AfroLedger's non-custodial marketplace for goods and services, NFTs and digital assets, and token trading. It includes:

- QR checkout through `NucleusCheckout`
- agent spending limits, x402 pay-per-call and an MCP server
- a plain-English contract explainer
- a role-based admin console at `/admin`
- the Axiom0 + Ollama daily show

It is a separate Cloudflare Worker from `onboarding/`. See [nucleus/README.md](nucleus/README.md) and [docs/NUCLEUS.md](docs/NUCLEUS.md).

## Verify and rehearse

```sh
npm install
npm test
node scripts/manifest.cjs genesis.example.json
```

Deploy or select a dedicated EvidenceRegistry for deeds. Use an independent governor
and human attestors. Never register personal evidence itself. Test governance recovery,
secure verifier enrollment, and signed requests using synthetic evidence. A quorum
proves control of distinct accounts. The review program must independently establish
that those accounts belong to different people and handle conflicts and appeals.
A duplicate deed could be submitted under different evidence decision IDs, so the
off-chain review process must deduplicate deeds. To migrate reward contracts,
pause the prior contract and reconcile already-paid decisions before activating its
replacement. Signature domains differ from the earlier rewards contract.

Example allocation order: publish and review the policy and intended addresses,
commit the exact versioned manifest with each coin, verify the deployed vesting terms
and governance addresses, and distribute only the approved amounts. A manifest
commitment makes a published plan verifiable. Compare it with actual transfers and
vault parameters to establish execution. Do not fund the example addresses.

## Applying the rest of the strategy documents

| Strategy area | Development approach |
| --- | --- |
| Supply, economics, and real-world utility | Fixed supply and vesting first. Pilot merchant checkout, tipping and grants against actual usage. Measure activity and fee revenue separately from token prices. |
| Scaling, accessibility, and user experience | Benchmark fees, confirmation times and workload capacity on Base Sepolia. Prototype recoverable wallets, opt-in fee sponsorship, readable usernames, and cautious payment recovery. |
| Privacy, data, and compliance | Keep ancestry, deeds, personal and health information off-chain. Evaluate narrow selective-disclosure proofs. Seek partner review before identity, payment, or regulated-asset integrations. |
| Treasury, security, and governance | Test multisigs and pause roles, publish allocation and treasury records, then seek independent review. Add spending policies, formal verification of critical invariants and transparent community governance as the project matures. |
| AI, developer tools, and network infrastructure | Axiom0 supports human verification. Prioritize open specifications, local testing and read APIs. Explore content provenance and infrastructure extensions with measured requirements. |
| Adoption, partnerships, and market access | Use AfroBook for demos, education and feedback. Test merchant utility with pilot partners before evaluating liquidity, listings, custody, or investment. |
| Bitcoin-style protocol features | The existing Bitcoin-style subsidy simulator is an economic model. A production blockchain with mining or different consensus needs a separate design decision, implementation and security work. |

Price-support mechanisms, buyback-and-burn promotion, yield or revenue-sharing promises,
algorithmic pegs, opaque trading, hype-driven distribution, and sensitive-data storage
on public chains are outside this development build. Do not interpret benchmarks
or design goals as guarantees. Obtain an independent contract audit and regulatory
review before any launch or real-value integration.

The archived launch-candidate token contracts and AfroLedger foundation were reused
for compatibility. OpenZeppelin primitives are pinned in package.json. The new reward
contract changes the claim schema, so older reward signatures cannot be reused.

## Culture-led development

### AfroKoin creator payments

`AfroKoinCreatorSplit` is a prefunded-by-purchase payment splitter for music
releases, beat licensing, podcast production, and other original work. Bind the
contract to the selected deployed AFK and a hash of the reviewed agreement. The
agreement should identify paid collaborators, their shares, the rounding recipient,
and the rights or services actually covered. Shares total 10,000 basis points.
The first payee receives sub-unit rounding remainders. A payer uses an opaque
reference and approves the split to spend the exact agreed AFK amount. Each
collaborator withdraws their own accrued share. A payer/reference pair is payable
once, while different payers may reuse a reference without blocking each other.

Payment routing supplies neither a rights registry nor proof of title, usage
measurement, licensing enforcement, escrow, or automatic royalties from a
streaming service. Negotiate rights, order fulfillment and refunds separately.
Changes to participants or splits require a new agreement and a new splitter.
Send payments through `pay`; direct token transfers are not allocated or recoverable.

### GodKoin cultural service

`scripts/cultural-deeds.cjs` provides an initial catalog for archival preservation,
youth mentoring, elder support, and neighborhood service. It generates a salted
evidence commitment and case-specific guidance for reviewers. Integrators must
store the private review record securely and enforce uniqueness of an intake-assigned
event ID across the entire program before recording any approval. Reuse the saved
salt when recomputing a commitment. Do not use names, emails, school identifiers,
medical records, or evidence file contents as public references.

The helper has no signing, enrollment, or payout authority. Keep source documents,
identifiers and the salt in a restricted review system. The human attestor commits
the root to a dedicated deed registry after review, and independent wallet
verifiers sign the reward ticket only after validating the deed. Existing on-chain
quorum, pause, and rolling limits apply. No health or ancestry intake is added here.

### Follow-on pilots

Creator and merchant checkout can start with a Blueback Radio creator agreement,
followed by opt-in Kansas City merchant discovery and spending tests. HBCU archival
efforts, apprenticeship grants, and local mutual aid can inform later program
categories after partner agreements. Plan independent review for housing,
remittances, lending, investment returns, institutional reparations disbursement,
and health research before implementing real-value flows or collecting data.
No user tier, rights, return, or cash redemption is created by this code.

## Release requirements

See [Release decision and open gates](RELEASE-NOTES.md) and the [500-item roadmap](500-Development-Roadmap.md).
The updated rewards contract packs a timestamp and reward amount into one storage
slot per claim and accumulates expired records locally before persisting the rolling
window. Payouts can continue only within fixed limits and from existing treasury funds.

## About the developer

[Howard “Cricket” Rice, Kansas City technology entrepreneur](https://github.com/therealstablegenius/cinepi5/blob/main/docs/howard-rice.md), also develops [Say the Name](https://saythename.cricket/#sensory), an assistive communication project. His developer profile includes additional projects and licensing contact information.
