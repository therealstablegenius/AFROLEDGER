#!/usr/bin/env node
// AFROLEDGER MCP server — machine-readable discovery & execution for AI agents.
// Exposes the venue as Model Context Protocol tools with JSON schemas: query liquidity, inspect assets,
// simulate slippage, route, trade, post intents, and pay for premium data over x402 within hard budgets.
//
//   AFROLEDGER_API_URL=http://localhost:8402 AGENT_PRIVATE_KEY=0x... node src/mcp/server.js
//
// Claude Desktop / any MCP client config:
//   { "mcpServers": { "afroledger": { "command": "node", "args": ["/path/to/services/src/mcp/server.js"],
//     "env": { "AFROLEDGER_API_URL": "...", "AGENT_PRIVATE_KEY": "...", "X402_MAX_PER_REQUEST": "10000", "X402_HOURLY_BUDGET": "1000000" } } } }
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { ethers } from "ethers";
import { createPayingFetch } from "../x402/index.js";

export function createMcpServer({ apiUrl = process.env.AFROLEDGER_API_URL || "http://localhost:8402", privateKey = process.env.AGENT_PRIVATE_KEY, fetchImpl = fetch } = {}) {
  const wallet = privateKey ? new ethers.Wallet(privateKey) : null;
  const payingFetch = wallet
    ? createPayingFetch({
        wallet, fetchImpl,
        networks: (process.env.X402_NETWORKS || "base,base-sepolia,localhost").split(","),
        maxPerRequest: process.env.X402_MAX_PER_REQUEST ?? "10000",   // $0.01 in USDC atomic units
        hourlyBudget: process.env.X402_HOURLY_BUDGET ?? "1000000",    // $1.00 / hour
      })
    : null;

  async function call(method, path, body, { signed = false, paid = false } = {}) {
    const url = new URL(path, apiUrl);
    const headers = { "content-type": "application/json" };
    const payload = body ? JSON.stringify(body) : undefined;
    if (signed) {
      if (!wallet) throw new Error("AGENT_PRIVATE_KEY not set — trading tools disabled");
      const ts = Date.now();
      const msg = `${method}\n${url.pathname}${url.search}\n${ts}\n${ethers.sha256(ethers.toUtf8Bytes(payload ?? ""))}`;
      Object.assign(headers, { "X-AGENT-ADDRESS": wallet.address, "X-AGENT-TS": String(ts), "X-AGENT-SIG": await wallet.signMessage(msg) });
    }
    const f = paid ? payingFetch : fetchImpl;
    if (paid && !f) throw new Error("AGENT_PRIVATE_KEY not set — cannot pay x402");
    const r = await f(url, { method, headers, body: payload });
    const text = await r.text();
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    if (!r.ok) throw new Error(`${r.status} ${typeof data === "string" ? data : JSON.stringify(data)}`);
    return data;
  }

  const ok = (data) => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: Array.isArray(data) ? { items: data } : data });
  const fail = (e) => ({ isError: true, content: [{ type: "text", text: String(e.message || e) }] });
  const wrap = (fn) => async (args) => { try { return ok(await fn(args)); } catch (e) { return fail(e); } };

  const server = new McpServer({ name: "afroledger", version: "0.1.0" });

  server.registerTool("list_assets", {
    title: "List listed assets",
    description: "Assets on AFROLEDGER grouped by AI-economy vertical (money, compute, intelligence, verifiable, data, agents, rwa, derivatives, native). Filter by vertical/status/complianceClass.",
    inputSchema: { vertical: z.string().optional(), status: z.enum(["listed", "gated", "planned", "pending-integration"]).optional() },
  }, wrap(({ vertical, status }) => call("GET", `/v1/assets?${new URLSearchParams(Object.entries({ vertical, status }).filter(([, v]) => v))}`)));

  server.registerTool("get_asset", {
    title: "Asset metadata", description: "Metadata, use case, compliance class and settlement notes for one asset symbol.",
    inputSchema: { symbol: z.string() },
  }, wrap(({ symbol }) => call("GET", `/v1/assets/${encodeURIComponent(symbol)}`)));

  server.registerTool("list_markets", { title: "Markets", description: "Tradable order-book markets with tick and lot sizes.", inputSchema: {} },
    wrap(() => call("GET", "/v1/markets")));

  server.registerTool("get_orderbook", {
    title: "Order book", description: "Top-of-book depth snapshot (bids/asks as [price, qty]) with mid and last trade.",
    inputSchema: { symbol: z.string(), depth: z.number().int().min(1).max(50).default(10) },
  }, wrap(({ symbol, depth }) => call("GET", `/v1/book/${symbol}?depth=${depth}`)));

  server.registerTool("simulate_order", {
    title: "Simulate slippage", description: "Walk the book for a market order without trading: average price, worst price, slippage in bps vs mid, unfilled size.",
    inputSchema: { symbol: z.string(), side: z.enum(["buy", "sell"]), qty: z.number().positive() },
  }, wrap(({ symbol, side, qty }) => call("GET", `/v1/simulate?symbol=${symbol}&side=${side}&qty=${qty}`)));

  server.registerTool("best_execution_route", {
    title: "Best-execution route (paid, x402)", description: "Route across the AFROLEDGER CLOB and external market makers. Costs $0.0002, paid automatically over x402 within budget.",
    inputSchema: { symbol: z.string(), side: z.enum(["buy", "sell"]), qty: z.number().positive() },
  }, wrap((a) => call("POST", "/v1/premium/route", a, { paid: true })));

  server.registerTool("get_trade_tape", {
    title: "Tick data (paid, x402)", description: "Full recent trade tape for a market. Costs $0.001 over x402.",
    inputSchema: { symbol: z.string() },
  }, wrap(({ symbol }) => call("GET", `/v1/premium/ticks?symbol=${symbol}`, undefined, { paid: true })));

  server.registerTool("place_order", {
    title: "Place order", description: "Place a limit or market order as this agent. Compliance screening applies (agent must be linked to a KYC'd owner).",
    inputSchema: {
      symbol: z.string(), side: z.enum(["buy", "sell"]), type: z.enum(["limit", "market"]).default("limit"),
      qty: z.number().positive(), price: z.number().positive().optional(), tif: z.enum(["GTC", "IOC", "FOK"]).optional(),
      postOnly: z.boolean().optional(), clientId: z.string().optional(),
    },
  }, wrap((a) => call("POST", "/v1/orders", a, { signed: true })));

  server.registerTool("cancel_order", {
    title: "Cancel order", description: "Cancel one of this agent's resting orders.",
    inputSchema: { symbol: z.string(), orderId: z.string() },
  }, wrap(({ symbol, orderId }) => call("DELETE", `/v1/orders/${symbol}/${orderId}`, undefined, { signed: true })));

  server.registerTool("submit_intent", {
    title: "Submit intent", description: "Broadcast an outcome instead of raw orders (e.g. inference tokens + data + compute under a max cost). Solvers compete; poll get_intent for the winner.",
    inputSchema: {
      want: z.array(z.object({ kind: z.enum(["token", "inference", "data", "compute"]) }).passthrough()).min(1),
      maxCostUsd: z.number().positive(), deadline: z.number().int().optional(),
    },
  }, wrap((a) => call("POST", "/v1/intents", a, { signed: true })));

  server.registerTool("get_intent", {
    title: "Intent status", description: "Auction status, bids and winning solver for an intent.",
    inputSchema: { id: z.string() },
  }, wrap(({ id }) => call("GET", `/v1/intents/${id}`)));

  server.registerTool("verify_reserves", {
    title: "Proof-of-reserves inclusion", description: "Fetch the Merkle inclusion proof for an account's custodial balance in the latest reserves epoch.",
    inputSchema: { account: z.string() },
  }, wrap(({ account }) => call("GET", `/v1/por/proof/${account}`)));

  server.registerTool("whoami", { title: "Agent identity", description: "This agent's signing address (bind it in AgentRegistry + ComplianceRegistry.linkAgent).", inputSchema: {} },
    wrap(async () => ({ address: wallet?.address ?? null, api: apiUrl })));

  return server;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = createMcpServer();
  await server.connect(new StdioServerTransport());
}
