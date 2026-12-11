# Release decision and open gates

AfroLedger is the platform and registry. AfroKoin (AFK) is its proposed payment
token for community commerce and agreed creator splits. GodKoin (GDK) is its
proposed reward token for completed, human-verified cultural or community work.
Both pilot contracts are ERC-20 tokens for Base Sepolia. A standalone L1 and
Bitcoin-style mining remain architecture options, separate from this release.

The development contracts use a fixed 100,000 units per coin. Funding a vault
or distributor moves existing coins. The production cap, allocation percentages,
vesting terms, initial float, and treasury governance await ratification.

The initial proof of utility is a Kansas City creator payment split and a
separate verified-service reward. Suggested first-cohort participants are opt-in
creators, collaborators, local merchants and community organizations selected
for a testnet rehearsal. Track successful payments, fee and latency percentiles,
repeat use, false approvals, and treasury reconciliation. Exchange listings,
liquidity, and fiat partners are separate decisions after utility testing.

Run `node scripts/release-gates.cjs` to check the frozen candidate digest and
five required review records. A changed candidate or changed evidence fails the
check. A passing result only indicates documents match the supplied record.
The tool does not authenticate reviewer identity or confer approval. Use
independent human sign-off and review the contents. There is no deploy, sale
or mainnet authorization mechanism in this package.

The original v1.3 archive is held separately, SHA-256
`f955d1634ef3feaede11326619413ba990db5a2b87c463e8b4e14da186a62537`.
The archived policy checks were rerun on untouched files. The archived
Foundry suite is a separate check and remains open.
