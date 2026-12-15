// Point the storefront at your venue API and deployed contracts (contracts/deployments/<chainId>.json).
window.AFROLEDGER = {
  api: location.origin + "/marketplace",
  chainId: 84532, // Base Sepolia
  rpc: "https://sepolia.base.org",
  contracts: {
    AfroMarket: "",        // fill after `npm run deploy:local` / testnet deploy
    ProofOfReserves: "",
  },
  paymentToken: { address: "", symbol: "USDC", decimals: 6 },
  // Operator display rate for dual dollar/test-koin pricing during the
  // genesis rehearsal. Test koins have no monetary value and no market;
  // this is a rehearsal pricing label, not a market price.
  displayRate: { koinsPerUsd: 1 },
  explorer: "https://sepolia.basescan.org",
};
