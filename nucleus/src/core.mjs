// Pure helpers shared by the Worker, the MCP server and tests. No I/O here.
import { Interface, id as keccakText, verifyMessage, getAddress, parseUnits } from 'ethers';
import { MERCHANTS, DEED_CATEGORIES, VERIFIED } from './catalog.mjs';

export const CHECKOUT_ABI = [
  'function pay(bytes32 merchantId,address token,uint256 amount,bytes32 ref,bytes32 deedMemory,uint8 purpose)',
  'event Receipt(bytes32 indexed merchantId,address indexed payer,address indexed token,address payout,uint256 amount,bytes32 ref,bytes32 deedMemory,uint8 purpose)',
];
export const checkoutIface = new Interface(CHECKOUT_ABI);
export const now = () => Math.floor(Date.now() / 1000);
export const wallet = a => { try { const w = getAddress(String(a)); return /^0x0{40}$/i.test(w) ? null : w; } catch { return null; } };
export const merchantId = slug => keccakText(slug);

export function tokenAddress(env, symbol) {
  if (symbol === 'AFK') return wallet(env.AFK_ADDRESS);
  if (symbol === 'GDK') return wallet(env.GDK_ADDRESS);
  return VERIFIED[symbol + '@' + env.NETWORK]?.address || null;
}
export const decimalsOf = symbol => (symbol === 'USDC' || symbol === 'PYUSD' ? 6 : 18);

// QR checkout: EIP-681 URI plus raw calldata. The member's wallet signs; funds go wallet to wallet.
export function payRequest(env, { merchant, token = 'GDK', amount, ref, deed = '', purpose = 0 }) {
  const m = MERCHANTS.find(x => x.slug === merchant);
  if (!m) throw new Error('unknown merchant');
  if (!m.accepts.includes(token)) throw new Error('merchant does not accept ' + token);
  if (!/^\d+(\.\d{1,18})?$/.test(String(amount || '')) || Number(amount) <= 0) throw new Error('amount must be a positive decimal');
  const p = Number(purpose);
  if (!(p === 0 || DEED_CATEGORIES.some(d => d.id === p))) throw new Error('unknown deed category');
  const atomic = parseUnits(String(amount), decimalsOf(token)).toString();
  const refHash = keccakText(String(ref || crypto.randomUUID()));
  const deedHash = deed ? keccakText(String(deed).slice(0, 280)) : '0x' + '0'.repeat(64);
  const checkout = wallet(env.NUCLEUS_CHECKOUT), tokenAddr = tokenAddress(env, token);
  const base = { merchant: m.name, merchantId: merchantId(m.slug), token, amount: String(amount), amountAtomic: atomic, ref: refHash, deedMemory: deedHash, purpose: p, chainId: Number(env.CHAIN_ID) };
  if (!checkout || !tokenAddr) return { ...base, ready: false, reason: 'NucleusCheckout or ' + token + ' not deployed on ' + env.NETWORK + ' yet', uri: null, calldata: null };
  const calldata = checkoutIface.encodeFunctionData('pay', [base.merchantId, tokenAddr, atomic, refHash, deedHash, p]);
  const uri = `ethereum:${checkout}@${env.CHAIN_ID}/pay?bytes32=${base.merchantId}&address=${tokenAddr}&uint256=${atomic}&bytes32=${refHash}&bytes32=${deedHash}&uint8=${p}`;
  return { ...base, ready: true, to: checkout, tokenAddress: tokenAddr, calldata, uri, approveFirst: { spender: checkout, token: tokenAddr, amount: atomic } };
}

// Signed writes: wallets (humans or agent session keys) sign a canonical EIP-191 message.
export async function sha256Hex(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export const canonical = v => JSON.stringify(v, Object.keys(v).sort());
export async function signedMessage(origin, chainId, action, nonce, payload) {
  return `The Nucleus by AfroLedger\nAction: ${action}\nOrigin: ${origin}\nChain ID: ${chainId}\nNonce: ${nonce}\nPayload SHA-256: ${await sha256Hex(canonical(payload))}\nThis signature does not move funds.`;
}
export async function recoverSigner(origin, chainId, action, { nonce, payload, signature }) {
  if (!/^[0-9a-f]{32}$/.test(String(nonce)) || !payload || typeof payload !== 'object') return null;
  try { return wallet(verifyMessage(await signedMessage(origin, chainId, action, nonce, payload), signature)); } catch { return null; }
}

export const KINDS = ['good', 'service', 'nft', 'digital', 'model', 'gpu', 'agent', 'data'];
export function validListing(p) {
  const e = [];
  if (!KINDS.includes(p.kind)) e.push('kind');
  if (typeof p.title !== 'string' || p.title.length < 2 || p.title.length > 120) e.push('title');
  if (p.description && String(p.description).length > 2000) e.push('description');
  if (!/^\d{1,40}$/.test(String(p.price_atomic))) e.push('price_atomic');
  if (!['AFK', 'GDK', 'USDC'].includes(p.token)) e.push('token');
  if (['nft', 'digital', 'model', 'gpu'].includes(p.kind) && p.contract && !wallet(p.contract)) e.push('contract');
  if (p.standard && !['ERC-721', 'ERC-1155'].includes(p.standard)) e.push('standard');
  const r = Number(p.royalty_bps || 0); if (!Number.isInteger(r) || r < 0 || r > 2500) e.push('royalty_bps');
  if (typeof p.merchant !== 'string' || p.merchant.length > 80) e.push('merchant');
  return e;
}
export function validIntent(p) {
  const e = [];
  if (!p.want || typeof p.want !== 'object' || JSON.stringify(p.want).length > 1000) e.push('want');
  if (!/^\d{1,40}$/.test(String(p.max_atomic))) e.push('max_atomic');
  if (!['AFK', 'GDK', 'USDC'].includes(p.token)) e.push('token');
  const ttl = Number(p.ttl_seconds); if (!Number.isInteger(ttl) || ttl < 60 || ttl > 7 * 86400) e.push('ttl_seconds');
  return e;
}

// Non-custodial trading hand-off: the user's own wallet signs on an existing Base DEX.
export function swapLink(env, { sell = 'USDC', buy = 'GDK', amount = '' }) {
  const chain = env.NETWORK === 'eip155:8453' ? 'base' : 'base_sepolia';
  const a = tokenAddress(env, sell), b = tokenAddress(env, buy);
  const missing = [[sell, a], [buy, b]].filter(([, x]) => !x).map(([s]) => s);
  if (missing.length) return { ready: false, reason: missing.join(', ') + ' not deployed on ' + env.NETWORK, url: null };
  const u = new URL('https://app.uniswap.org/swap');
  u.searchParams.set('chain', chain); u.searchParams.set('inputCurrency', a); u.searchParams.set('outputCurrency', b);
  if (/^\d+(\.\d+)?$/.test(String(amount))) { u.searchParams.set('value', String(amount)); u.searchParams.set('field', 'input'); }
  const home = ['AFK', 'GDK'].some(s => s === sell || s === buy);
  return { ready: true, url: u.toString(), custody: 'none: your wallet signs on Uniswap', note: home ? 'AFK/GDK route only after a liquidity pool is seeded. No pool is assumed.' : null };
}

export function csv(rows) {
  const cols = ['created_at_utc', 'source', 'payer', 'payee', 'token', 'amount_atomic', 'tx_hash', 'network', 'memo'];
  const esc = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"' : s; };
  return [cols.join(','), ...rows.map(r => [new Date(r.created_at * 1000).toISOString(), r.source, r.payer, r.payee, r.token, r.amount_atomic, r.tx_hash, r.network, r.memo].map(esc).join(','))].join('\n') + '\n';
}
