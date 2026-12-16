-- The Nucleus admin console: roles, sessions, audit trail, members, reports, settings.
-- Additive only. Existing tables keep working; new listing columns have defaults.

-- Wallet-based admin accounts. Roles, lowest to highest: viewer, support, moderator, steward, owner.
CREATE TABLE IF NOT EXISTS admins (
  address TEXT PRIMARY KEY,           -- checksummed wallet that signs in
  role TEXT NOT NULL CHECK (role IN ('viewer','support','moderator','steward','owner')),
  label TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  added_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_login_at INTEGER
);

-- Sign-in sessions. Only the SHA-256 of the session token is stored.
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  address TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  ip TEXT
);
CREATE INDEX IF NOT EXISTS admin_sessions_addr ON admin_sessions(address);

-- Append-only audit trail of every admin action and sign-in attempt.
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  actor TEXT NOT NULL,                -- admin wallet or 'steward-token'
  role TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT,                        -- JSON
  ip TEXT
);
CREATE INDEX IF NOT EXISTS audit_at ON audit_log(at);
CREATE INDEX IF NOT EXISTS audit_actor ON audit_log(actor, at);

-- Kill switches and site notice.
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Member roster (25-member genesis group first). Suspended wallets cannot list, post intents or quote.
CREATE TABLE IF NOT EXISTS members (
  address TEXT PRIMARY KEY,
  label TEXT NOT NULL DEFAULT '',
  tier TEXT NOT NULL DEFAULT 'member' CHECK (tier IN ('genesis','member')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  note TEXT NOT NULL DEFAULT '',
  added_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Merchant overrides on top of the catalog (pause a merchant's QR checkout, add a note).
CREATE TABLE IF NOT EXISTS merchant_overrides (
  slug TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
  note TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Buyer reports on listings, signed by the reporter's wallet.
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL,
  reporter TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  resolution TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  closed_at INTEGER,
  closed_by TEXT
);
CREATE INDEX IF NOT EXISTS reports_status ON reports(status, created_at);

ALTER TABLE listings ADD COLUMN featured INTEGER NOT NULL DEFAULT 0;
ALTER TABLE listings ADD COLUMN moderation_note TEXT NOT NULL DEFAULT '';
ALTER TABLE listings ADD COLUMN reviewed_by TEXT;
ALTER TABLE listings ADD COLUMN updated_at INTEGER;
