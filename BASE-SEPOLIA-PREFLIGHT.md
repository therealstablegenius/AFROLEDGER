# AfroKoin and GodKoin testnet deployment preflight

This procedure produces two unsigned ERC-20 contract creation transactions
for Base Sepolia (chain ID 84532). Neither script collects a private key nor
broadcasts a transaction. The Cloudflare Worker has no deployment authority.

1. Install the pinned dependencies with `npm ci --include=dev`, then run `npm test`.
   Review `START-HERE.md` and the five open release gates.
2. Use the shape of `genesis.example.json` to prepare a reviewed AFK manifest
   and a reviewed GDK manifest. Set symbols to AFK and GDK respectively.
   Enter real testnet addresses in place of examples. The two treasuries and
   two guardians must be separate. Reconcile each manifest to the fixed
   100,000-unit development supply. The validator checks format and balance;
   the operator must verify custody, governance, underlying agreements, and
   allocation approval independently. The treasury initially receives 98,700 units.
   Each token creates and funds its own immutable 1,300-unit developer vesting
   vault during deployment. In the founder row, wallet is Howard Rice’s reviewed
   beneficiary address and must match vesting.beneficiary. Read the generated
   vault address from developerVault(). The other rows describe distributions
   from the treasury.
3. Generate a deterministic unsigned plan:

   ```sh
   node scripts/prepare-deployment.cjs AFK.json GDK.json > unsigned-plan.json
   ```

   Review the chain ID, candidate revision, constructor inputs and exact
   calldata with your deployment tooling. Each entry is a contract creation
   transaction with no destination and zero ETH value. Use a trusted
   deployer funded only with testnet ETH to sign it when explicitly approved.
4. Once both transactions are mined, verify them before distributing any units
   or adding the addresses to Cloudflare:

   ```sh
   node scripts/prepare-deployment.cjs AFK.json GDK.json AFK_TX_HASH GDK_TX_HASH
   ```

   Set `BASE_SEPOLIA_RPC_URL` securely in the environment for this command.
   The RPC must support historical calls for the transaction block. The
   verifier checks chain ID, creation calldata, receipt, symbol, decimals,
   cap, supply, exact manifest hash, developer vault funding and vesting terms, and the treasury balance at the
   end of the deployment block. Wait for the confirmation policy you choose
   and independently check the receipts and verified source with an explorer.
5. After verifying the coins, configure the separate ledger registry, any other vesting
   vaults, creator agreements and human-verified GodKoin reward distributor.
   Inspect the contract and pause permissions before funding, then rehearse
   micropayments and rewards with test tokens and synthetic evidence.

This is a local verification of the deployment flow. Remote staging,
governance sign-off, independent audit and a mainnet release remain separate.
