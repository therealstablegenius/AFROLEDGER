# The Nucleus venue (optional Node service)

This service is folded in from the reference package `afroledger-marketplace-v0.1`. It runs next to the Cloudflare Worker for institutional and agent traffic that needs a long-running process:

- **Order book:** a central limit order book (CLOB) reached over REST, WebSocket and a FIX 4.4 gateway (`src/orderbook`, `src/api`, `src/fix`).
- **Liquidity:** an RFQ aggregator that merges the book with outside market-maker quotes (`src/liquidity`).
- **Intents:** an intents pool that solvers fill through `IntentSettlement.sol` (`src/intents`).
- **Compliance:** KYC tiers, a sanctions list and jurisdiction rules (`src/compliance`).
- **Tax and audit:** FIFO, LIFO and HIFO lots, plus a Form 8949 CSV (`src/tax`).
- **Proof of reserves:** a Merkle liability tree that matches `ProofOfReserves.sol` (`src/por`).
- **Custody and bridging:** adapters for the CCTP and CCIP bridges (`src/custody`, `src/bridge`).
- **x402:** paid routes that verify EIP-3009 authorizations (`src/x402`).
- **MCP:** a stdio server for agents with 13 tools (`src/mcp`).

```
cd nucleus/venue
npm install
npm test           # 16 tests
npm start          # REST + WebSocket on :8402 (PORT to change)
FIX_PORT=9878 npm start
npm run mcp        # MCP stdio server
```

## Safety defaults

- **Paid routes:** these stay closed (HTTP 503) until `X402_PAY_TO` is set. The reference package defaulted to the `0x…dEaD` burn address, which would have destroyed payments. That default has been removed.
- **Seed liquidity:** `SEED_LIQUIDITY=1` fills the book with synthetic dev quotes, and `/health` says so (`liquidity: "synthetic-dev-seed (NOT market prices)"`). Never show those numbers as real prices.
- **In-memory state:** the order book, nonces and intents live in memory only. Run a single process, or persist state first.
- **FIX:** the gateway has no TLS of its own. Put a TLS terminator in front of it.
- **Regulated asset classes:** RWAs, derivatives and prediction markets stay off until counsel and licensed partners sign off. See `docs/NUCLEUS.md`.
