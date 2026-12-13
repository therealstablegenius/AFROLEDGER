PRAGMA foreign_keys=ON;
CREATE TABLE members (
 id TEXT PRIMARY KEY, wallet TEXT NOT NULL UNIQUE, chain_id INTEGER NOT NULL CHECK(chain_id=84532),
 created_at INTEGER NOT NULL, consent_version TEXT NOT NULL, display_name TEXT NOT NULL DEFAULT '',
 contact_email TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'registered' CHECK(status IN ('registered','suspended'))
);
CREATE TABLE programs (symbol TEXT PRIMARY KEY, label TEXT NOT NULL);
INSERT INTO programs VALUES ('AFK','AfroKoin'),('GDK','GodKoin');
CREATE TABLE memberships (
 member_id TEXT NOT NULL REFERENCES members(id), symbol TEXT NOT NULL REFERENCES programs(symbol),
 status TEXT NOT NULL DEFAULT 'interest' CHECK(status IN ('interest','under_review','approved','revoked')),
 PRIMARY KEY(member_id,symbol)
);
CREATE TABLE challenges (
 id TEXT PRIMARY KEY, wallet TEXT NOT NULL, action TEXT NOT NULL CHECK(action IN ('register','login')),
 message TEXT NOT NULL, expires_at INTEGER NOT NULL, claim TEXT UNIQUE
);
CREATE TABLE sessions (
 digest TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id), expires_at INTEGER NOT NULL
);
CREATE INDEX session_expiry ON sessions(expires_at);
CREATE INDEX challenge_expiry ON challenges(expires_at);
CREATE TABLE attestations (
 member_id TEXT NOT NULL REFERENCES members(id), symbol TEXT NOT NULL REFERENCES programs(symbol),
 decision_id TEXT NOT NULL UNIQUE, root TEXT NOT NULL UNIQUE, chain_id INTEGER NOT NULL CHECK(chain_id=84532),
 registry TEXT NOT NULL, tx_hash TEXT NOT NULL, created_at INTEGER NOT NULL,
 PRIMARY KEY(member_id,symbol)
);
CREATE TABLE protocol_catalog (
 symbol TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'research' CHECK(status IN ('research','sandbox','approved','disabled'))
);
INSERT INTO protocol_catalog(symbol,name,role) VALUES
 ('NEAR','NEAR Protocol','Cross-chain and agent infrastructure'),
 ('TAO','Bittensor','Decentralized machine intelligence'),
 ('VIRTUAL','Virtuals Protocol','Agent services'),
 ('OLAS','Olas','Autonomous agent orchestration'),
 ('RENDER','Render Network','Distributed rendering and compute'),
 ('AKT','Akash Network','Cloud and GPU compute'),
 ('IO','io.net','Distributed GPU compute'),
 ('VVV','Venice','Private inference evaluation'),
 ('FET','Fetch.ai / ASI','Agent coordination and services');
CREATE TABLE participation (
 member_id TEXT NOT NULL REFERENCES members(id), area TEXT NOT NULL CHECK(area IN ('compute','agents','intelligence','enterprise','service','education')),
 created_at INTEGER NOT NULL, PRIMARY KEY(member_id,area)
);
CREATE TABLE support_requests (
 id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id),
 topic TEXT NOT NULL CHECK(topic IN ('wallet','membership','enterprise','compute','service')),
 created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed'))
);
