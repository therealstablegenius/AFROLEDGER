// MCP (Model Context Protocol) server over JSON-RPC 2.0 at POST /mcp (streamable HTTP, JSON responses).
// Tools are read-only or "prepare" tools: they never sign, hold keys or move funds.
import { assets, MERCHANTS, NATIVE_LISTINGS, RAILS, DEED_CATEGORIES, permission } from './catalog.mjs';
import { payRequest } from './core.mjs';
import { paymentRequired } from './x402.mjs';
import { blueprint, TRADING_CLOSED } from './blueprint.mjs';

const obj = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
export const TOOLS = [
  { name: 'blueprint', description: 'The AFROLEDGER Master Marketplace Blueprint: the loop, the three doors and their status, phases, gates and open founder decisions.', inputSchema: obj() },
  { name: 'list_merchants', description: 'Proposed founding circle. None accepts koins until each has agreed in writing and terms are set.', inputSchema: obj() },
  { name: 'list_assets', description: 'AI asset catalog by layer with verified contract addresses and listing status. No prices.', inputSchema: obj({ layer: { type: 'string' } }) },
  { name: 'list_native', description: 'Machine-native listing types (GPU vouchers, model royalties, agents, x402, escrow).', inputSchema: obj() },
  { name: 'list_rails', description: 'Every marketplace rail and whether it is built, gated or next-phase.', inputSchema: obj() },
  { name: 'check_permission', description: 'Jurisdiction gate for an asset symbol.', inputSchema: obj({ symbol: { type: 'string' }, jurisdiction: { type: 'string' } }, ['symbol']) },
  { name: 'prepare_payment', description: 'Build an EIP-681 QR URI and calldata for a NucleusCheckout payment. The payer wallet must sign.', inputSchema: obj({ merchant: { type: 'string', enum: MERCHANTS.map(m => m.slug) }, token: { type: 'string', enum: ['AFK', 'GDK'] }, amount: { type: 'string' }, ref: { type: 'string' }, deed: { type: 'string' }, purpose: { type: 'integer', enum: [0, ...DEED_CATEGORIES.map(d => d.id)] } }, ['merchant', 'token', 'amount']) },
  { name: 'x402_requirements', description: 'The x402 v2 PaymentRequired object for the paid Nucleus API.', inputSchema: obj() },
  { name: 'swap_link', description: 'Token trading is off under the blueprint; returns the gate notice.', inputSchema: obj({ sell: { type: 'string' }, buy: { type: 'string' }, amount: { type: 'string' } }, ['sell', 'buy']) },
  { name: 'list_intents', description: 'Open intents on the solver board, with quotes.', inputSchema: obj() },
  { name: 'explain_contract', description: 'Plain-language summary of what an NFT or token contract does: verification, owner powers, metadata changes, minting, royalties and red flags. Always pair with the explorer link.', inputSchema: obj({ address: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$' } }, ['address']) },
  { name: 'list_listings', description: 'Live goods, services, NFT and digital-asset listings.', inputSchema: obj({ kind: { type: 'string' } }) },
];

export async function handleMcp(msg, ctx) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
  if (msg.id === undefined) return null; // notification (e.g. notifications/initialized)
  const ok = result => ({ jsonrpc: '2.0', id: msg.id, result });
  const text = v => ok({ content: [{ type: 'text', text: JSON.stringify(v) }], structuredContent: Array.isArray(v) ? { items: v } : v });
  const p = msg.params || {};
  switch (msg.method) {
    case 'initialize': return ok({ protocolVersion: '2025-06-18', capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'the-nucleus', title: 'The Nucleus by AfroLedger', version: '0.1.0' }, instructions: 'Read-only and prepare-only tools. Payments are signed by the caller wallet.' });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: TOOLS });
    case 'tools/call': {
      const a = p.arguments || {};
      try {
        switch (p.name) {
          case 'blueprint': return text(blueprint(ctx.settings || {}));
          case 'list_merchants': return text(MERCHANTS);
          case 'list_assets': return text(assets(ctx.env).filter(x => !a.layer || x.layer === a.layer));
          case 'list_native': return text(NATIVE_LISTINGS);
          case 'list_rails': return text(RAILS);
          case 'check_permission': return text(permission(a));
          case 'prepare_payment': return text(payRequest(ctx.env, a));
          case 'x402_requirements': return text(paymentRequired(ctx.env, ctx.origin + '/api/x402/market', 'The Nucleus machine market snapshot'));
          case 'swap_link': return text({ ready: false, gated: true, reason: TRADING_CLOSED });
          case 'list_intents': return text(ctx.intents ? await ctx.intents() : []);
          case 'explain_contract': if (!ctx.explain) throw new Error('explainer unavailable'); return text(await ctx.explain(a.address));
          case 'list_listings': return text(ctx.listings ? await ctx.listings(a.kind) : []);
          default: return { jsonrpc: '2.0', id: msg.id, error: { code: -32602, message: 'Unknown tool: ' + p.name } };
        }
      } catch (e) {
        return ok({ content: [{ type: 'text', text: String(e.message || e) }], isError: true });
      }
    }
    default: return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'Method not found' } };
  }
}
