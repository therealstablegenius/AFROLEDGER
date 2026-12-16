// AFROLEDGER venue API: REST + WebSocket market data/trading, x402-paid premium endpoints,
// intents, compliance, tax/audit, proof of reserves. FIX runs as a separate gateway (src/fix/gateway.js)
// that shares the same Exchange when started in-process.
import express from "express";
import http from "node:http";
import { WebSocketServer } from "ws";
import { ethers } from "ethers";
import { Exchange } from "../orderbook/engine.js";
import { LiquidityAggregator, seedBook, HttpRfqAdapter } from "../liquidity/aggregator.js";
import { catalog, listAssets, getAsset } from "../catalog/index.js";
import { x402Middleware, settlers } from "../x402/index.js";
import { ComplianceService, SanctionsList } from "../compliance/screening.js";
import { computeTax, form8949Csv } from "../tax/engine.js";
import { buildLiabilityTree } from "../por/merkle.js";
import { IntentPool } from "../intents/pool.js";

export function loadConfig(env = process.env) {
  return {
    port: Number(env.PORT || 8402),
    network: env.X402_NETWORK || "base-sepolia",
    payTo: env.X402_PAY_TO || "", // no default payee: paid routes answer 503 until X402_PAY_TO is set
    asset: env.X402_ASSET || "0x036CbD53842c5426634e7929541eC2318f3dCF7e", // USDC on Base Sepolia
    settle: env.X402_SETTLE || "deferred",
    facilitatorUrl: env.X402_FACILITATOR_URL,
    settlerKey: env.X402_SETTLER_KEY,
    rpcUrl: env.RPC_URL,
    apiKeys: Object.fromEntries((env.AFROLEDGER_API_KEYS || "").split(",").filter(Boolean).map((kv) => kv.split(":"))),
    complianceMode: env.COMPLIANCE_MODE || "enforce",
    kycWebhookSecret: env.KYC_WEBHOOK_SECRET || "",
    sanctionsFile: env.SANCTIONS_FILE,
    seed: env.SEED_LIQUIDITY === "1",
    rfqAdapters: env.RFQ_ADAPTERS ? JSON.parse(env.RFQ_ADAPTERS) : [],
    adminKey: env.ADMIN_KEY || "",
    corsOrigins: (env.CORS_ORIGINS || "*").split(",").map((x) => x.trim()),
    staticDir: env.STATIC_DIR || "",
  };
}

export function createApp(cfg = loadConfig()) {
  const exchange = new Exchange(catalog.markets);
  const aggregator = new LiquidityAggregator(exchange, cfg.rfqAdapters.map((a) => new HttpRfqAdapter(a)));
  const sanctions = new SanctionsList();
  if (cfg.sanctionsFile) sanctions.loadFile(cfg.sanctionsFile, "OFAC-SDN");
  const compliance = new ComplianceService({ sanctions });
  const intents = new IntentPool();
  const ledger = new Map();           // custodial balances (USDC atomic) for Proof of Reserves
  const deferredPayments = [];        // x402 'deferred' settlement queue
  let porTree = null;

  if (cfg.seed) {
    // Synthetic dev liquidity — NOT market prices.
    const refs = { "RENDER-USDC": 50_000, "AKT-USDC": 20_000, "TAO-USDC": 30_000, "FET-USDC": 7_000, "BTC-USDC": 180_000, "GPUH-H100-USDC": 2_100 };
    for (const [s, ref] of Object.entries(refs)) seedBook(exchange.book(s), { ref });
  }

  let settle;
  if (cfg.settle === "facilitator") settle = settlers.facilitator(cfg.facilitatorUrl);
  else if (cfg.settle === "direct") settle = settlers.direct(new ethers.Wallet(cfg.settlerKey, new ethers.JsonRpcProvider(cfg.rpcUrl)));
  else settle = settlers.deferred(deferredPayments);

  const app = express();
  app.use(express.json({ limit: "2mb" }));
  app.set("trust proxy", true);
  app.use((req, res, next) => {
    const origin = req.get("origin");
    if (origin && (cfg.corsOrigins.includes("*") || cfg.corsOrigins.includes(origin))) {
      res.set("Access-Control-Allow-Origin", cfg.corsOrigins.includes("*") ? "*" : origin);
      res.set("Access-Control-Allow-Headers", "content-type,x-payment,x-api-key,x-agent-address,x-agent-ts,x-agent-sig");
      res.set("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
      res.set("Access-Control-Expose-Headers", "x-payment-response");
    }
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
  if (cfg.staticDir) app.use("/", express.static(cfg.staticDir));

  // ---------------------------------------------------------------- auth
  // API key (humans, institutions) or signed request (agents): X-AGENT-ADDRESS, X-AGENT-TS, X-AGENT-SIG
  // where SIG = personal_sign(`${method}\n${path}\n${ts}\n${sha256(body)}`)
  function authenticate(req) {
    const key = req.get("X-API-KEY");
    if (key && cfg.apiKeys[key]) return { owner: cfg.apiKeys[key], via: "api-key" };
    const addr = req.get("X-AGENT-ADDRESS"), ts = Number(req.get("X-AGENT-TS")), sig = req.get("X-AGENT-SIG");
    if (addr && ts && sig) {
      if (Math.abs(Date.now() - ts) > 30_000) return null;
      const bodyHash = ethers.sha256(ethers.toUtf8Bytes(req.body && Object.keys(req.body).length ? JSON.stringify(req.body) : ""));
      const msg = `${req.method}\n${req.originalUrl}\n${ts}\n${bodyHash}`;
      try {
        if (ethers.verifyMessage(msg, sig).toLowerCase() === addr.toLowerCase()) return { owner: ethers.getAddress(addr), via: "agent-sig" };
      } catch { return null; }
    }
    return null;
  }
  const requireAuth = (req, res, next) => {
    const who = authenticate(req);
    if (!who) return res.status(401).json({ error: "unauthorized: X-API-KEY or X-AGENT-* signature required" });
    req.who = who;
    next();
  };
  const requireAdmin = (req, res, next) => (cfg.adminKey && req.get("X-ADMIN-KEY") === cfg.adminKey ? next() : res.status(403).json({ error: "admin only" }));

  // ---------------------------------------------------------------- x402 premium endpoints
  app.use(x402Middleware({
    network: cfg.network, payTo: cfg.payTo, asset: cfg.asset, settle,
    routes: {
      "GET /v1/premium/ticks": { price: "0.001", description: "Full tick-by-tick trade tape for a market" },
      "GET /v1/premium/depth": { price: "0.0005", description: "Full-depth order book (all levels)" },
      "POST /v1/premium/route": { price: "0.0002", description: "Best-execution route across CLOB + external market makers" },
    },
  }));

  const tape = new Map(); // symbol -> recent trades
  for (const [symbol, book] of exchange.books) {
    tape.set(symbol, []);
    book.on("trade", (t) => {
      const arr = tape.get(symbol);
      arr.push(t);
      if (arr.length > 5000) arr.shift();
    });
  }

  app.get("/v1/premium/ticks", (req, res) => res.json({ symbol: req.query.symbol, trades: tape.get(req.query.symbol) || [], paidBy: req.x402?.payer }));
  app.get("/v1/premium/depth", (req, res) => res.json(exchange.humanSnapshot(req.query.symbol, 10_000)));
  app.post("/v1/premium/route", async (req, res) => {
    const { symbol, side, qty } = req.body;
    res.json(await aggregator.route(symbol, side, exchange.toLots(symbol, qty)));
  });

  // ---------------------------------------------------------------- public market data
  app.get("/health", (_req, res) => res.json({ ok: true, markets: exchange.books.size, liquidity: cfg.seed ? "synthetic-dev-seed (NOT market prices)" : "live-orders-and-rfq-only" }));
  app.get("/v1/assets", (req, res) => res.json(listAssets(req.query)));
  app.get("/v1/assets/:symbol", (req, res) => (getAsset(req.params.symbol) ? res.json(getAsset(req.params.symbol)) : res.status(404).json({ error: "unknown asset" })));
  app.get("/v1/verticals", (_req, res) => res.json(catalog.verticals));
  app.get("/v1/markets", (_req, res) => res.json(catalog.markets));
  app.get("/v1/book/:symbol", (req, res) => {
    try { res.json(exchange.humanSnapshot(req.params.symbol, Math.min(Number(req.query.depth || 20), 50))); }
    catch (e) { res.status(404).json({ error: e.message }); }
  });
  app.get("/v1/simulate", (req, res) => {
    try {
      const { symbol, side, qty } = req.query;
      const s = exchange.book(symbol).simulate(side, exchange.toLots(symbol, qty));
      res.json({ ...s, requested: exchange.fromLots(symbol, s.requested), notional: s.avgPrice ? +(exchange.fromTicks(symbol, s.avgPrice) * exchange.fromLots(symbol, s.filled)).toPrecision(12) : 0, avgPrice: s.avgPrice && exchange.fromTicks(symbol, s.avgPrice), worstPrice: exchange.fromTicks(symbol, s.worstPrice), mid: exchange.fromTicks(symbol, s.mid), filled: exchange.fromLots(symbol, s.filled), unfilled: exchange.fromLots(symbol, s.unfilled) });
    } catch (e) { res.status(400).json({ error: e.message }); }
  });

  // ---------------------------------------------------------------- trading
  app.post("/v1/orders", requireAuth, (req, res) => {
    try {
      const { symbol, side, type = "limit", price, qty, tif, postOnly, clientId } = req.body;
      const book = exchange.book(symbol);
      const mid = book.mid();
      const estPrice = price ?? (mid != null ? exchange.fromTicks(symbol, mid) : 0);
      if (cfg.complianceMode !== "off" && ethers.isAddress(req.who.owner)) {
        const quoteUsd = Number(qty) * Number(estPrice); // all markets quote in USDC
        const s = compliance.screenTransaction({ from: req.who.owner, usd: quoteUsd, assetClass: getAsset(symbol.split("-")[0])?.complianceClass || "CRYPTO" });
        if (s.decision !== "allow" && cfg.complianceMode === "enforce") return res.status(403).json({ error: "compliance", decision: s.decision, flags: s.flags });
      }
      const r = book.place({
        side, type, qty: exchange.toLots(symbol, qty), price: price != null ? exchange.toTicks(symbol, price) : undefined,
        tif, postOnly, clientId, owner: req.who.owner,
      });
      res.status(r.order.status === "rejected" ? 409 : 201).json(humanOrder(symbol, r));
    } catch (e) { res.status(400).json({ error: e.message }); }
  });
  app.delete("/v1/orders/:symbol/:id", requireAuth, (req, res) => {
    try {
      const o = exchange.book(req.params.symbol).cancel(req.params.id, req.who.owner);
      o ? res.json({ id: o.id, status: o.status }) : res.status(404).json({ error: "not found" });
    } catch (e) { res.status(403).json({ error: e.message }); }
  });

  function humanOrder(symbol, { order, fills }) {
    return {
      order: { ...order, price: exchange.fromTicks(symbol, order.price), qty: exchange.fromLots(symbol, order.qty), remaining: exchange.fromLots(symbol, order.remaining) },
      fills: fills.map((f) => ({ ...f, price: exchange.fromTicks(symbol, f.price), qty: exchange.fromLots(symbol, f.qty) })),
    };
  }

  // ---------------------------------------------------------------- intents
  app.post("/v1/intents", requireAuth, (req, res) => {
    try { res.status(201).json(intents.submit({ ...req.body, agent: req.who.owner })); } catch (e) { res.status(400).json({ error: e.message }); }
  });
  app.post("/v1/intents/:id/bids", requireAuth, (req, res) => {
    try { res.json(intents.bid(req.params.id, { ...req.body, solver: req.who.owner })); } catch (e) { res.status(409).json({ error: e.message }); }
  });
  app.get("/v1/intents/:id", (req, res) => (intents.get(req.params.id) ? res.json(intents.get(req.params.id)) : res.status(404).json({ error: "not found" })));

  // ---------------------------------------------------------------- compliance
  app.post("/v1/compliance/kyc-webhook", async (req, res) => {
    if (!cfg.kycWebhookSecret || req.get("X-WEBHOOK-SECRET") !== cfg.kycWebhookSecret) return res.status(403).json({ error: "bad secret" });
    try { res.json(await compliance.kycWebhook(req.body)); } catch (e) { res.status(400).json({ error: e.message }); }
  });
  app.post("/v1/compliance/screen", requireAuth, (req, res) => res.json(compliance.screenTransaction(req.body)));
  app.get("/v1/compliance/audit", requireAdmin, (_req, res) => res.json(compliance.audit.slice(-1000)));

  // ---------------------------------------------------------------- tax & audit
  app.post("/v1/tax/report", (req, res) => {
    try {
      const r = computeTax(req.body.events || [], { method: req.body.method, marks: req.body.marks });
      if (req.query.format === "csv") return res.type("text/csv").send(form8949Csv(r));
      res.json(r);
    } catch (e) { res.status(400).json({ error: e.message }); }
  });

  // ---------------------------------------------------------------- proof of reserves
  app.post("/v1/admin/ledger", requireAdmin, (req, res) => {
    for (const { account, balance } of req.body.balances || []) ledger.set(ethers.getAddress(account), BigInt(balance));
    res.json({ accounts: ledger.size });
  });
  app.post("/v1/admin/por/epoch", requireAdmin, (_req, res) => {
    porTree = buildLiabilityTree([...ledger].map(([account, balance]) => ({ account, balance })));
    res.json({ root: porTree.root, totalLiabilities: porTree.total.toString(), accounts: ledger.size, next: "publish root on-chain: ProofOfReserves.publish(token, root, total, offchainReserves, auditHash)" });
  });
  app.get("/v1/por/proof/:account", (req, res) => {
    if (!porTree) return res.status(404).json({ error: "no epoch yet" });
    const p = porTree.proof(req.params.account);
    p ? res.json({ root: porTree.root, account: ethers.getAddress(req.params.account), balance: p.balance.toString(), proof: p.proof }) : res.status(404).json({ error: "account not in epoch" });
  });

  app.get("/v1/admin/x402/deferred", requireAdmin, (_req, res) => res.json(deferredPayments.map((d) => ({ at: d.at, payer: d.payload.payload.authorization.from, value: d.payload.payload.authorization.value }))));

  // ---------------------------------------------------------------- server + websockets
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws) => {
    const subs = new Set();
    const listeners = [];
    ws.on("message", (raw) => {
      let m;
      try { m = JSON.parse(raw); } catch { return ws.send(JSON.stringify({ error: "bad json" })); }
      if (m.op === "subscribe") {
        const book = exchange.books.get(m.symbol);
        if (!book) return ws.send(JSON.stringify({ error: "unknown symbol" }));
        const k = `${m.channel}:${m.symbol}`;
        if (subs.has(k)) return;
        subs.add(k);
        if (m.channel === "book") {
          ws.send(JSON.stringify({ channel: "book", type: "snapshot", data: exchange.humanSnapshot(m.symbol) }));
          const fn = () => ws.readyState === 1 && ws.send(JSON.stringify({ channel: "book", type: "update", data: exchange.humanSnapshot(m.symbol, 10) }));
          book.on("book", fn);
          listeners.push(() => book.off("book", fn));
        } else if (m.channel === "trades") {
          const fn = (t) => ws.readyState === 1 && ws.send(JSON.stringify({ channel: "trades", data: { ...t, price: exchange.fromTicks(m.symbol, t.price), qty: exchange.fromLots(m.symbol, t.qty) } }));
          book.on("trade", fn);
          listeners.push(() => book.off("trade", fn));
        }
        ws.send(JSON.stringify({ ok: true, subscribed: k }));
      } else if (m.op === "ping") ws.send(JSON.stringify({ op: "pong", ts: Date.now() }));
    });
    ws.on("close", () => listeners.forEach((off) => off()));
  });

  return { app, server, exchange, aggregator, compliance, intents, ledger, deferredPayments, wss };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cfg = loadConfig();
  const { server, exchange } = createApp(cfg);
  if (process.env.FIX_PORT) {
    const { startFixGateway } = await import("../fix/gateway.js");
    startFixGateway({ exchange, port: Number(process.env.FIX_PORT), compIds: (process.env.FIX_COMP_IDS || "").split(",").filter(Boolean) });
  }
  server.listen(cfg.port, () => console.log(`AFROLEDGER venue API on :${cfg.port} (x402 ${cfg.network}, settle=${cfg.settle}, compliance=${cfg.complianceMode})`));
}
