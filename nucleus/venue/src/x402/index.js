// x402: HTTP-native payments (HTTP 402 Payment Required) for agents.
// Server: an endpoint answers 402 with PaymentRequirements; the client signs an EIP-3009
// transferWithAuthorization for the exact amount and retries with an X-PAYMENT header; the server
// verifies, settles (via a facilitator or directly on-chain), and serves the response with X-PAYMENT-RESPONSE.
// "exact" scheme on EVM, x402Version 1.
import { ethers } from "ethers";

export const NETWORKS = {
  base: 8453,
  "base-sepolia": 84532,
  avalanche: 43114,
  "avalanche-fuji": 43113,
  polygon: 137,
  "polygon-amoy": 80002,
  localhost: 1337,
};

const AUTH_TYPES = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
};

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64");
const unb64 = (s) => JSON.parse(Buffer.from(s, "base64").toString("utf8"));

/** Price in human units ("0.001") -> atomic string for a token with `decimals`. */
export function toAtomic(price, decimals = 6) {
  return ethers.parseUnits(String(price), decimals).toString();
}

export function paymentRequirements({ price, decimals = 6, payTo, asset, network, resource, description = "", mimeType = "application/json", maxTimeoutSeconds = 60, tokenName = "USD Coin", tokenVersion = "2" }) {
  return {
    scheme: "exact",
    network,
    maxAmountRequired: toAtomic(price, decimals),
    resource,
    description,
    mimeType,
    payTo: ethers.getAddress(payTo),
    maxTimeoutSeconds,
    asset: ethers.getAddress(asset),
    extra: { name: tokenName, version: tokenVersion },
  };
}

function domainFor(req) {
  const chainId = NETWORKS[req.network];
  if (!chainId) throw new Error(`unsupported network ${req.network}`);
  return { name: req.extra.name, version: req.extra.version, chainId, verifyingContract: req.asset };
}

// ------------------------------------------------------------------ client (agent side)

export async function signPayment(wallet, req, { now = Math.floor(Date.now() / 1000) } = {}) {
  const authorization = {
    from: wallet.address,
    to: req.payTo,
    value: req.maxAmountRequired,
    validAfter: String(now - 5),
    validBefore: String(now + req.maxTimeoutSeconds),
    nonce: ethers.hexlify(ethers.randomBytes(32)),
  };
  const signature = await wallet.signTypedData(domainFor(req), AUTH_TYPES, authorization);
  return b64({ x402Version: 1, scheme: "exact", network: req.network, payload: { signature, authorization } });
}

/**
 * fetch() that pays 402s automatically, inside hard budgets.
 * Budgets here are a second line of defense; the on-chain AgentAccount session limits are the first.
 */
export function createPayingFetch({ wallet, networks = ["base", "base-sepolia"], assets, maxPerRequest, hourlyBudget, fetchImpl = fetch, log = () => {} }) {
  let windowStart = Date.now(), spent = 0n;
  const maxReq = maxPerRequest != null ? BigInt(maxPerRequest) : null;
  const hourly = hourlyBudget != null ? BigInt(hourlyBudget) : null;

  return async function payingFetch(url, init = {}) {
    const first = await fetchImpl(url, init);
    if (first.status !== 402) return first;
    const body = await first.json();
    const req = (body.accepts || []).find(
      (a) => a.scheme === "exact" && networks.includes(a.network) && (!assets || assets.map((x) => x.toLowerCase()).includes(a.asset.toLowerCase()))
    );
    if (!req) throw new Error("x402: no acceptable payment option");
    const amount = BigInt(req.maxAmountRequired);
    if (maxReq != null && amount > maxReq) throw new Error(`x402: price ${amount} exceeds per-request cap ${maxReq}`);
    if (Date.now() - windowStart > 3_600_000) { windowStart = Date.now(); spent = 0n; }
    if (hourly != null && spent + amount > hourly) throw new Error("x402: hourly budget exhausted");
    const header = await signPayment(wallet, req);
    spent += amount;
    log({ event: "x402.pay", url: String(url), amount: amount.toString(), payTo: req.payTo });
    const headers = new Headers(init.headers || {});
    headers.set("X-PAYMENT", header);
    return fetchImpl(url, { ...init, headers });
  };
}

// ------------------------------------------------------------------ server side

/** Verify an X-PAYMENT header against requirements. Pure, no chain access. */
export function verifyPayment(header, req, { usedNonces, now = Math.floor(Date.now() / 1000) } = {}) {
  let p;
  try { p = unb64(header); } catch { return { valid: false, reason: "malformed X-PAYMENT" }; }
  if (p.x402Version !== 1 || p.scheme !== "exact") return { valid: false, reason: "unsupported scheme/version" };
  if (p.network !== req.network) return { valid: false, reason: "wrong network" };
  const a = p.payload?.authorization;
  if (!a || !p.payload.signature) return { valid: false, reason: "missing authorization" };
  if (ethers.getAddress(a.to) !== ethers.getAddress(req.payTo)) return { valid: false, reason: "wrong payee" };
  if (BigInt(a.value) < BigInt(req.maxAmountRequired)) return { valid: false, reason: "insufficient amount" };
  if (Number(a.validAfter) > now) return { valid: false, reason: "not yet valid" };
  if (Number(a.validBefore) <= now) return { valid: false, reason: "expired" };
  const key = `${ethers.getAddress(a.from)}:${a.nonce}`;
  if (usedNonces?.has(key)) return { valid: false, reason: "replayed nonce" };
  let signer;
  try { signer = ethers.verifyTypedData(domainFor(req), AUTH_TYPES, a, p.payload.signature); } catch { return { valid: false, reason: "bad signature" }; }
  if (ethers.getAddress(signer) !== ethers.getAddress(a.from)) return { valid: false, reason: "signer != from" };
  return { valid: true, payer: signer, payload: p, nonceKey: key };
}

const TOKEN_ABI = ["function transferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce,bytes signature)"];

/** Settlement strategies. */
export const settlers = {
  /** Hand off to an x402 facilitator (POST /settle). */
  facilitator: (url) => async (payload, req) => {
    const r = await fetch(new URL("/settle", url), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ x402Version: 1, paymentPayload: payload, paymentRequirements: req }),
    });
    const j = await r.json();
    if (!r.ok || !j.success) throw new Error(j.errorReason || `facilitator ${r.status}`);
    return { transaction: j.transaction, network: req.network };
  },
  /** Submit transferWithAuthorization ourselves (we pay gas). */
  direct: (signer) => async (payload, req) => {
    const t = new ethers.Contract(req.asset, TOKEN_ABI, signer);
    const a = payload.payload.authorization;
    const tx = await t.transferWithAuthorization(a.from, a.to, a.value, a.validAfter, a.validBefore, a.nonce, payload.payload.signature);
    const rc = await tx.wait();
    return { transaction: rc.hash, network: req.network };
  },
  /** Accept now, settle later in batches (sub-cent payments where gas would dominate). Signed authorizations are kept. */
  deferred: (queue) => async (payload, req) => {
    queue.push({ payload, req, at: Date.now() });
    return { transaction: null, network: req.network, deferred: true };
  },
};

/**
 * Express middleware.
 * routes: { "GET /v1/data/ticks": { price: "0.001", description: "..." } }
 */
export function x402Middleware({ routes, payTo, asset, network, decimals = 6, tokenName, tokenVersion, settle, onPaid = () => {} }) {
  const used = new Set();
  return async (req, res, next) => {
    const route = routes[`${req.method} ${req.path}`];
    if (!route) return next();
    if (!payTo || !ethers.isAddress(payTo) || /^0x0{40}$|dead$/i.test(payTo))
      return res.status(503).json({ error: "paid route disabled: set X402_PAY_TO to the treasury address that should receive payments" });
    const resource = `${req.protocol}://${req.get("host")}${req.originalUrl}`;
    const requirements = paymentRequirements({ price: route.price, decimals, payTo, asset, network, resource, description: route.description, tokenName, tokenVersion });
    const header = req.get("X-PAYMENT");
    if (!header) return res.status(402).json({ x402Version: 1, error: "X-PAYMENT header is required", accepts: [requirements] });
    const v = verifyPayment(header, requirements, { usedNonces: used });
    if (!v.valid) return res.status(402).json({ x402Version: 1, error: v.reason, accepts: [requirements] });
    used.add(v.nonceKey);
    try {
      const s = await settle(v.payload, requirements);
      res.set("X-PAYMENT-RESPONSE", b64({ success: true, transaction: s.transaction, network: s.network, payer: v.payer }));
      onPaid({ payer: v.payer, amount: requirements.maxAmountRequired, route: `${req.method} ${req.path}`, ...s });
      req.x402 = { payer: v.payer, ...s };
      next();
    } catch (e) {
      used.delete(v.nonceKey);
      res.status(402).json({ x402Version: 1, error: `settlement failed: ${e.message}`, accepts: [requirements] });
    }
  };
}
