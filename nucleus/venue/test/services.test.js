import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { ethers } from "ethers";
import { OrderBook } from "../src/orderbook/engine.js";
import { LiquidityAggregator, StaticLadderAdapter } from "../src/liquidity/aggregator.js";
import { createApp, loadConfig } from "../src/api/server.js";
import { createPayingFetch, verifyPayment, paymentRequirements, signPayment } from "../src/x402/index.js";
import { ComplianceService, SanctionsList, TIER } from "../src/compliance/screening.js";
import { computeTax, form8949Csv } from "../src/tax/engine.js";
import { buildLiabilityTree, verify } from "../src/por/merkle.js";
import { encode, decode, frames, startFixGateway } from "../src/fix/gateway.js";
import { createMcpServer } from "../src/mcp/server.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { planBridge } from "../src/bridge/index.js";

// ------------------------------------------------------------------ order book
test("CLOB: price-time priority, partial fills, IOC/FOK/post-only, cancel", () => {
  const b = new OrderBook("X");
  const a1 = b.place({ side: "sell", price: 101, qty: 5, owner: "a" }).order;
  b.place({ side: "sell", price: 101, qty: 5, owner: "b" });
  b.place({ side: "sell", price: 102, qty: 10, owner: "c" });
  const r = b.place({ side: "buy", price: 101, qty: 7, owner: "t" });
  assert.deepEqual(r.fills.map((f) => [f.maker, f.qty]), [["a", 5], ["b", 2]]);
  assert.equal(r.order.status, "filled");
  assert.equal(b.orders.has(a1.id), false);
  assert.equal(b.place({ side: "buy", price: 103, qty: 100, tif: "FOK" }).order.status, "killed");
  assert.equal(b.place({ side: "buy", price: 102, qty: 1, postOnly: true }).order.status, "rejected");
  const ioc = b.place({ side: "buy", price: 101, qty: 10, tif: "IOC" });
  assert.equal(ioc.fills[0].qty, 3);
  assert.equal(ioc.order.status, "partially_filled_cancelled");
  const rest = b.place({ side: "buy", price: 99, qty: 4, owner: "z" }).order;
  assert.equal(b.cancel(rest.id, "z").status, "cancelled");
  assert.throws(() => b.place({ side: "buy", price: 1.5, qty: 1 }));
});

test("CLOB: slippage simulation", () => {
  const b = new OrderBook("X");
  b.place({ side: "buy", price: 99, qty: 10 });
  b.place({ side: "sell", price: 101, qty: 10 });
  b.place({ side: "sell", price: 103, qty: 10 });
  const s = b.simulate("buy", 20);
  assert.equal(s.avgPrice, 102);
  assert.equal(s.mid, 100);
  assert.equal(s.slippageBps, 200);
  assert.equal(s.worstPrice, 103);
});

test("aggregator: routes across CLOB + external MM for best price", async () => {
  const exchange = { book: () => book };
  const book = new OrderBook("X");
  book.place({ side: "sell", price: 100, qty: 5 });
  book.place({ side: "sell", price: 104, qty: 50 });
  const agg = new LiquidityAggregator(exchange, [new StaticLadderAdapter({ name: "mm1", ref: 100, spreadTicks: 1, levels: 3, size: 5 })]);
  const r = await agg.route("X", "buy", 20);
  assert.deepEqual(r.legs.map((l) => [l.venue, l.price, l.qty]), [["afroledger-clob", 100, 5], ["mm1", 101, 5], ["mm1", 102, 5], ["mm1", 103, 5]]);
  assert.equal(r.avgPrice, 101.5);
});

// ------------------------------------------------------------------ x402
test("x402: sign/verify, wrong payee, replay, expiry", async () => {
  const w = ethers.Wallet.createRandom();
  const req = paymentRequirements({ price: "0.001", payTo: ethers.Wallet.createRandom().address, asset: ethers.Wallet.createRandom().address, network: "base-sepolia", resource: "https://x/y" });
  const h = await signPayment(w, req);
  const used = new Set();
  const v = verifyPayment(h, req, { usedNonces: used });
  assert.equal(v.valid, true);
  assert.equal(v.payer, w.address);
  used.add(v.nonceKey);
  assert.equal(verifyPayment(h, req, { usedNonces: used }).reason, "replayed nonce");
  assert.equal(verifyPayment(h, { ...req, payTo: w.address }).reason, "wrong payee");
  assert.equal(verifyPayment(h, req, { now: Math.floor(Date.now() / 1000) + 3600 }).reason, "expired");
  assert.equal(verifyPayment(h, { ...req, maxAmountRequired: "2000" }).reason, "insufficient amount");
});

// ------------------------------------------------------------------ live API (REST + WS + x402 + MCP + FIX)
let api, base, agent, cfg;
before(async () => {
  agent = ethers.Wallet.createRandom();
  cfg = { ...loadConfig({}), seed: true, adminKey: "admin-secret", kycWebhookSecret: "hook", network: "base-sepolia", payTo: ethers.Wallet.createRandom().address };
  api = createApp(cfg);
  await new Promise((r) => api.server.listen(0, r));
  base = `http://127.0.0.1:${api.server.address().port}`;
});
after(() => { api.wss.close(); api.server.close(); });

test("API: catalog + book + simulate", async () => {
  const assets = await (await fetch(`${base}/v1/assets?vertical=compute`)).json();
  assert.ok(assets.find((a) => a.symbol === "RENDER"));
  assert.ok(!assets.find((a) => a.vertical !== "compute"));
  const book = await (await fetch(`${base}/v1/book/RENDER-USDC?depth=3`)).json();
  assert.equal(book.bids.length, 3);
  assert.ok(book.asks[0][0] > book.bids[0][0]);
  const sim = await (await fetch(`${base}/v1/simulate?symbol=RENDER-USDC&side=buy&qty=1`)).json();
  assert.ok(sim.slippageBps >= 0);
});

test("x402 end-to-end: 402 -> agent pays -> premium data served, budget enforced", async () => {
  const r0 = await fetch(`${base}/v1/premium/ticks?symbol=RENDER-USDC`);
  assert.equal(r0.status, 402);
  const body = await r0.json();
  assert.equal(body.accepts[0].maxAmountRequired, "1000");
  const pay = createPayingFetch({ wallet: agent, networks: ["base-sepolia"], maxPerRequest: "5000", hourlyBudget: "1500" });
  const r1 = await pay(`${base}/v1/premium/ticks?symbol=RENDER-USDC`);
  assert.equal(r1.status, 200);
  const receipt = JSON.parse(Buffer.from(r1.headers.get("x-payment-response"), "base64").toString());
  assert.equal(receipt.payer, agent.address);
  assert.equal(api.deferredPayments.length, 1);
  await assert.rejects(pay(`${base}/v1/premium/ticks?symbol=RENDER-USDC`), /hourly budget/);
});

async function signedFetch(wallet, method, path, body) {
  const ts = Date.now();
  const payload = body ? JSON.stringify(body) : "";
  const sig = await wallet.signMessage(`${method}\n${path}\n${ts}\n${ethers.sha256(ethers.toUtf8Bytes(payload))}`);
  return fetch(base + path, { method, body: payload || undefined, headers: { "content-type": "application/json", "X-AGENT-ADDRESS": wallet.address, "X-AGENT-TS": String(ts), "X-AGENT-SIG": sig } });
}

test("trading: agent blocked until its owner is KYC'd, then trades", async () => {
  const order = { symbol: "RENDER-USDC", side: "buy", type: "limit", price: 4.9, qty: 2 };
  const r0 = await signedFetch(agent, "POST", "/v1/orders", order);
  assert.equal(r0.status, 403);
  const owner = ethers.Wallet.createRandom();
  const hook = await fetch(`${base}/v1/compliance/kyc-webhook`, { method: "POST", headers: { "content-type": "application/json", "X-WEBHOOK-SECRET": "hook" },
    body: JSON.stringify({ address: owner.address, status: "approved", level: "full", jurisdiction: "US", vendorRef: "inq_123" }) });
  assert.equal(hook.status, 200);
  api.compliance.linkAgent(agent.address, owner.address);
  const r1 = await signedFetch(agent, "POST", "/v1/orders", order);
  assert.equal(r1.status, 201);
  const j = await r1.json();
  assert.equal(j.order.status, "open");
  const del = await signedFetch(agent, "DELETE", `/v1/orders/RENDER-USDC/${j.order.id}`);
  assert.equal((await del.json()).status, "cancelled");
  const bad = await fetch(`${base}/v1/orders`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(order) });
  assert.equal(bad.status, 401);
});

test("WebSocket: book snapshot + trade stream", async () => {
  const { WebSocket } = await import("ws");
  const ws = new WebSocket(`${base.replace("http", "ws")}/ws`);
  const msgs = [];
  await new Promise((r) => ws.on("open", r));
  ws.on("message", (m) => msgs.push(JSON.parse(m)));
  ws.send(JSON.stringify({ op: "subscribe", channel: "book", symbol: "AKT-USDC" }));
  ws.send(JSON.stringify({ op: "subscribe", channel: "trades", symbol: "AKT-USDC" }));
  await new Promise((r) => setTimeout(r, 100));
  api.exchange.book("AKT-USDC").place({ side: "buy", type: "market", qty: 5, owner: "t" });
  await new Promise((r) => setTimeout(r, 100));
  ws.close();
  assert.ok(msgs.find((m) => m.channel === "book" && m.type === "snapshot"));
  assert.ok(msgs.find((m) => m.channel === "trades" && m.data.qty === 0.05));
});

test("MCP: agent discovers assets, simulates, and pays for a route over x402", async () => {
  const server = createMcpServer({ apiUrl: base, privateKey: ethers.Wallet.createRandom().privateKey });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test-agent", version: "1.0.0" });
  await Promise.all([server.connect(st), client.connect(ct)]);
  const tools = (await client.listTools()).tools.map((t) => t.name);
  for (const t of ["list_assets", "get_orderbook", "simulate_order", "best_execution_route", "place_order", "submit_intent"]) assert.ok(tools.includes(t), t);
  const la = await client.callTool({ name: "list_assets", arguments: { vertical: "intelligence" } });
  assert.ok(JSON.parse(la.content[0].text).some((a) => a.symbol === "TAO"));
  const sim = await client.callTool({ name: "simulate_order", arguments: { symbol: "TAO-USDC", side: "sell", qty: 0.05 } });
  assert.equal(sim.isError, undefined);
  const route = await client.callTool({ name: "best_execution_route", arguments: { symbol: "TAO-USDC", side: "buy", qty: 0.05 } });
  assert.equal(route.isError, undefined, route.content[0].text);
  assert.ok(JSON.parse(route.content[0].text).legs.length > 0);
  await client.close();
});

test("intents: solvers bid, cheapest full-coverage bid wins", async () => {
  const solverA = ethers.Wallet.createRandom(), solverB = ethers.Wallet.createRandom();
  const r = await signedFetch(agent, "POST", "/v1/intents", { want: [{ kind: "inference", model: "llama-3-70b", tokens: 50000 }, { kind: "data", feed: "live-market", mb: 10 }], maxCostUsd: 0.04 });
  const { id } = await r.json();
  const legs = [{ kind: "inference" }, { kind: "data" }];
  assert.equal((await signedFetch(solverA, "POST", `/v1/intents/${id}/bids`, { costUsd: 0.035, legs })).status, 200);
  assert.equal((await signedFetch(solverB, "POST", `/v1/intents/${id}/bids`, { costUsd: 0.031, legs })).status, 200);
  assert.equal((await signedFetch(solverB, "POST", `/v1/intents/${id}/bids`, { costUsd: 0.05, legs })).status, 409);
  await new Promise((res) => setTimeout(res, 300));
  const out = await (await fetch(`${base}/v1/intents/${id}`)).json();
  assert.equal(out.status, "won");
  assert.equal(out.winner.solver, solverB.address);
});

test("FIX 4.4: logon, NewOrderSingle -> ExecutionReports, cancel", async () => {
  const fix = startFixGateway({ exchange: api.exchange, port: 0, compIds: ["HEDGEFUND1"] });
  await new Promise((r) => fix.once("listening", r));
  const sock = net.connect(fix.address().port, "127.0.0.1");
  const st = { buf: "" }, got = [];
  sock.on("data", (c) => { st.buf += c.toString("latin1"); for (const f of frames(st)) got.push(decode(f.raw)); });
  let seq = 1;
  const send = (t, f) => sock.write(encode([[35, t], [49, "HEDGEFUND1"], [56, "AFROLEDGER"], [34, seq++], [52, "20261213-00:00:00"], ...f]));
  await new Promise((r) => sock.on("connect", r));
  send("A", [[98, 0], [108, 30]]);
  send("D", [[11, "c1"], [55, "FET-USDC"], [54, 1], [38, "10"], [40, 2], [44, "0.6"], [59, 1]]);   // rests
  send("D", [[11, "c2"], [55, "FET-USDC"], [54, 1], [38, "1"], [40, 1]]);                           // market, fills
  send("F", [[11, "c3"], [41, "c1"], [55, "FET-USDC"], [54, 1]]);
  await new Promise((r) => setTimeout(r, 200));
  sock.end(); fix.close();
  assert.equal(got[0].get("35"), "A");
  const ers = got.filter((m) => m.get("35") === "8");
  assert.ok(ers.find((m) => m.get("11") === "c1" && m.get("150") === "0"));
  assert.ok(ers.find((m) => m.get("11") === "c2" && m.get("150") === "F" && m.get("39") === "2"));
  assert.ok(ers.find((m) => m.get("11") === "c3" && m.get("150") === "4"));
});

test("proof of reserves via API: epoch root + inclusion proof verifies", async () => {
  const accts = Array.from({ length: 7 }, () => ethers.Wallet.createRandom().address);
  await fetch(`${base}/v1/admin/ledger`, { method: "POST", headers: { "content-type": "application/json", "X-ADMIN-KEY": "admin-secret" },
    body: JSON.stringify({ balances: accts.map((a, i) => ({ account: a, balance: String((i + 1) * 1_000_000) })) }) });
  const ep = await (await fetch(`${base}/v1/admin/por/epoch`, { method: "POST", headers: { "X-ADMIN-KEY": "admin-secret" } })).json();
  assert.equal(ep.totalLiabilities, "28000000");
  for (const a of accts) {
    const p = await (await fetch(`${base}/v1/por/proof/${a}`)).json();
    assert.equal(verify(p.root, a, BigInt(p.balance), p.proof), true);
  }
  assert.throws(() => buildLiabilityTree([{ account: accts[0], balance: 1 }, { account: accts[0], balance: 2 }]), /duplicate/);
});

// ------------------------------------------------------------------ compliance, tax, bridge
test("compliance: sanctions, tier, jurisdiction, velocity, travel rule", () => {
  const s = new SanctionsList();
  const bad = ethers.Wallet.createRandom().address;
  s.add(bad, "OFAC-SDN");
  const c = new ComplianceService({ sanctions: s, velocityUsdPerDay: 5000 });
  const ok = ethers.getAddress(ethers.Wallet.createRandom().address);
  c.identities.set(ok, { tier: TIER.VERIFIED, jurisdiction: "US" });
  assert.equal(c.screenTransaction({ from: ok, to: bad, usd: 10 }).decision, "block");
  assert.equal(c.screenTransaction({ from: ok, usd: 3500 }).travelRule, true);
  assert.equal(c.screenTransaction({ from: ok, usd: 2000 }).decision, "review"); // velocity 5.5k > 5k
  c.blockJurisdiction("RWA_SECURITY", "US");
  assert.ok(c.screenTransaction({ from: ok, usd: 1, assetClass: "RWA_SECURITY" }).flags.includes("from:jurisdiction"));
});

test("tax engine: FIFO gains, short vs long term, income, 8949 CSV", () => {
  const r = computeTax([
    { ts: "2025-01-01", type: "buy", asset: "RENDER", qty: 10, priceUsd: 5 },
    { ts: "2025-06-01", type: "buy", asset: "RENDER", qty: 10, priceUsd: 8 },
    { ts: "2026-03-01", type: "sell", asset: "RENDER", qty: 15, priceUsd: 10 },
    { ts: "2026-04-01", type: "income", asset: "USDC", qty: 100, priceUsd: 1, memo: "escrow payout" },
    { ts: "2026-04-02", type: "expense", asset: "USDC", qty: 0.5, priceUsd: 1, memo: "x402 API calls" },
  ], { marks: { RENDER: 12, USDC: 1 } });
  assert.equal(r.summary.longTermGain, 50);  // 10 @5 held > 1y
  assert.equal(r.summary.shortTermGain, 10); // 5 @8
  assert.equal(r.summary.ordinaryIncome, 100);
  assert.equal(r.summary.deductibleExpenses, 0.5);
  assert.equal(r.balanceSheet.assets.find((a) => a.asset === "RENDER").marketValue, 60);
  assert.match(form8949Csv(r), /10 RENDER,2025-01-01,2026-03-01,100.00,50.00,50.00,long/);
  assert.throws(() => computeTax([{ ts: "2026-01-01", type: "sell", asset: "X", qty: 1, priceUsd: 1 }]), /exceeds holdings/);
});

test("bridge planner: USDC uses CCTP, others CCIP", () => {
  assert.equal(planBridge({ asset: "USDC", fromChain: "base", toChain: "arbitrum" }).rail, "cctp");
  assert.equal(planBridge({ asset: "RENDER", fromChain: "base", toChain: "ethereum" }).rail, "ccip");
});

test("x402: paid routes stay closed when no payee is configured (no burn-address default)", async () => {
  const { x402Middleware } = await import("../src/x402/index.js");
  const mw = x402Middleware({ routes: { "GET /p": { price: "0.001" } }, payTo: "", asset: ethers.Wallet.createRandom().address, network: "base-sepolia" });
  let code, body;
  const res = { status(c) { code = c; return this; }, json(b) { body = b; return this; } };
  await mw({ method: "GET", path: "/p", get: () => undefined }, res, () => { code = "next"; });
  assert.equal(code, 503);
  assert.match(body.error, /X402_PAY_TO/);
});
