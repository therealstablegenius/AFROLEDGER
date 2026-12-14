-- The Nucleus marketplace state. Money never sits here: payments settle wallet-to-wallet on chain.
CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('good','service','nft','digital','model','gpu','agent','data')),
  merchant TEXT NOT NULL,            -- merchant slug or seller wallet
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_atomic TEXT NOT NULL,        -- decimal string in token atomic units
  token TEXT NOT NULL,               -- AFK | GDK | USDC
  standard TEXT,                     -- ERC-721 | ERC-1155 | null for goods/services
  contract TEXT,                     -- NFT / voucher contract, if any
  token_id TEXT,
  royalty_bps INTEGER NOT NULL DEFAULT 0 CHECK (royalty_bps BETWEEN 0 AND 2500),
  seller TEXT NOT NULL,              -- wallet that signed the listing
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','live','hidden')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS listings_status ON listings(status, kind);

CREATE TABLE IF NOT EXISTS intents (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,               -- signer wallet (human or agent session key)
  want TEXT NOT NULL,                -- JSON: what is wanted (asset, qty, sku)
  max_atomic TEXT NOT NULL,
  token TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','filled','cancelled','expired')),
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS quotes (
  id TEXT PRIMARY KEY,
  intent_id TEXT NOT NULL REFERENCES intents(id),
  solver TEXT NOT NULL,
  price_atomic TEXT NOT NULL,
  route TEXT NOT NULL,               -- JSON description of how the solver fills it
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS quotes_intent ON quotes(intent_id);

-- Settled x402 calls and indexed checkout receipts, for CSV tax/audit export.
CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,              -- x402 | checkout
  payer TEXT NOT NULL,
  payee TEXT NOT NULL,
  token TEXT NOT NULL,
  amount_atomic TEXT NOT NULL,
  tx_hash TEXT,
  network TEXT NOT NULL,
  memo TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS receipts_payer ON receipts(payer, created_at);

-- Single-use wallet sign-in nonces.
CREATE TABLE IF NOT EXISTS nonces (nonce TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);

-- Daily show scripts (Axiom0 + Ollama). Drafts until a steward approves.
CREATE TABLE IF NOT EXISTS shows (
  day TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  source TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved')),
  created_at INTEGER NOT NULL
);
