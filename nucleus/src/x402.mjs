// x402 v2 resource-server helpers (spec: github.com/coinbase/x402 specs/x402-specification-v2.md).
// The Worker never holds keys or funds: the payer's wallet signs an EIP-3009 authorization and a
// facilitator verifies and settles it on chain, straight to X402_PAY_TO.
import { VERIFIED } from './catalog.mjs';

export const b64 = obj => btoa(unescape(encodeURIComponent(JSON.stringify(obj))));
export const unb64 = s => JSON.parse(decodeURIComponent(escape(atob(s))));

export function requirements(env, url, description) {
  const usdc = VERIFIED['USDC@' + env.NETWORK];
  if (!usdc || !/^0x[0-9a-fA-F]{40}$/.test(env.X402_PAY_TO || '')) return null;
  return {
    scheme: 'exact',
    network: env.NETWORK,
    amount: String(env.X402_PRICE_ATOMIC || '1000'),
    asset: usdc.address,
    payTo: env.X402_PAY_TO,
    maxTimeoutSeconds: 60,
    extra: { name: env.NETWORK === 'eip155:8453' ? 'USD Coin' : 'USDC', version: '2' },
  };
}

export function paymentRequired(env, url, description, error = 'PAYMENT-SIGNATURE header is required') {
  const accepts = requirements(env, url, description);
  return { x402Version: 2, error, resource: { url, description, mimeType: 'application/json' }, accepts: accepts ? [accepts] : [], extensions: {} };
}

function sameRequirement(a, b) {
  return a && b && ['scheme', 'network', 'amount', 'asset', 'payTo'].every(k => String(a[k]).toLowerCase() === String(b[k]).toLowerCase());
}

async function facilitator(env, path, body, fetcher) {
  const r = await fetcher(env.X402_FACILITATOR_URL.replace(/\/$/, '') + path, {
    method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error('facilitator ' + path + ' HTTP ' + r.status);
  return r.json();
}

// Gate a handler behind an x402 payment. Returns a Response.
export async function withPayment(req, env, description, handler, { fetcher = fetch, onSettled } = {}) {
  const url = new URL(req.url).toString();
  const reqs = requirements(env, url, description);
  const deny = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'PAYMENT-REQUIRED': b64(body) } });
  if (!reqs) return Response.json({ error: 'x402 not configured: set X402_PAY_TO and a supported NETWORK' }, { status: 503 });
  const header = req.headers.get('PAYMENT-SIGNATURE');
  if (!header) return deny(402, paymentRequired(env, url, description));
  let payload;
  try { payload = unb64(header); } catch { return deny(402, paymentRequired(env, url, description, 'invalid PAYMENT-SIGNATURE encoding')); }
  if (payload?.x402Version !== 2 || !sameRequirement(payload.accepted, reqs)) return deny(402, paymentRequired(env, url, description, 'payment does not match requirements'));
  const body = { x402Version: 2, paymentPayload: payload, paymentRequirements: reqs };
  let v;
  try { v = await facilitator(env, '/verify', body, fetcher); } catch (e) { return Response.json({ error: 'facilitator unavailable' }, { status: 502 }); }
  if (!v?.isValid) return deny(402, paymentRequired(env, url, description, v?.invalidReason || 'invalid payment'));
  const result = await handler(v.payer);
  let s;
  try { s = await facilitator(env, '/settle', body, fetcher); } catch { return Response.json({ error: 'settlement unavailable' }, { status: 502 }); }
  if (!s?.success) return deny(402, paymentRequired(env, url, description, s?.errorReason || 'settlement failed'));
  if (onSettled) await onSettled({ payer: s.payer || v.payer, payee: reqs.payTo, token: reqs.asset, amount: reqs.amount, tx: s.transaction, network: s.network || reqs.network });
  const res = new Response(JSON.stringify(result), { status: 200, headers: { 'content-type': 'application/json', 'PAYMENT-RESPONSE': b64(s) } });
  return res;
}
