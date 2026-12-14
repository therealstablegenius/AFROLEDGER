# Life Ledger and Divine Ledger

Reconstructed AfroLedger pilot architecture from Howard Rice's program definitions.

Life Ledger recognizes a participant's voluntary, privately self-attested milestone for avoiding self-harm with a prefunded GodKoin reward. A human reviewer confirms consent and acceptance of the check-in under the program rules. An oracle cannot independently determine whether an injury occurred. No injury evidence, surveillance, abstinence streak, penalty, forfeiture, or negative report is required. Support remains available regardless of claims. Use synthetic participants for rehearsal.

Divine Ledger lets an enrolled church designate reviewers to approve service performed by a member or volunteer. Church enrollment and the private church-to-reviewer authorization belong to the program administrator. A church reviews its own service records. Enrollment is a role, not token ownership. Recheck active enrollment and consent before issuing payout signatures.

## Oracle and settlement
The off-chain program adapter checks the EIP-712 approval against a trusted enrollment map. The oracle operator submits only a stable random case key and salted commitment to ProgramEvidenceOracle. Use fresh cryptographically random 32-byte salts and persistent random case keys, never names or hashes of short answers. Both programs use the same ingress, evidence registry, payout pool and verifier roster to avoid tagging individual payouts by program. Wallet transfers, amounts and timing are public and may still be correlated.

submitApproval returns the recipient, amount, deadline, confirmed decision ID and evidence root from the transaction receipt. Independent reward verifiers should validate the private review and sign exactly this ticket using the existing GDK rewards domain. The recipient submits the signatures to programRewards.claim. The registry rejects invalidated decisions and the pool enforces limits, signature quorum and one payout per decision. A governor may revoke pending evidence, including after a reviewer withdraws approval. Settled transfers are final.

## Operator responsibilities
Keep case deduplication, human enrollment, consent, church authorization and duplicate checks across legacy pools in private durable storage. Reuse the original case key on retries. A trusted operator can bypass the off-chain adapter, so independent reward verifiers must recheck the underlying approval. Program limits are pooled across these two programs. The legacy deeds pool has independent limits. No real participant records, signer keys, treasury deposits or live endpoints are included.

## Local rehearsal
Run npm install and npm test. The virtual stack's manifest exports programOracle, programRegistry and programRewards. The AfroLedger directory registers LifeLedger and DivineLedger as two policies served by the shared oracle and publishes the program payout contract separately. Existing ERC-20 supply, developer vesting and ancestry records require no changes. Pilot amounts and funding are synthetic.
