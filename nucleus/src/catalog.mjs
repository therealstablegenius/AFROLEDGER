// The Nucleus catalog. Symbols are identifiers for research and routing, not endorsements,
// prices or investment advice. Only addresses checked against the issuer's own docs are filled in.
export const VERIFIED = {
  'USDC@eip155:8453': { address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6, source: 'https://developers.circle.com/stablecoins/usdc-contract-addresses' },
  'USDC@eip155:84532': { address: '0x036CbD53842c5426634e7929541eC2318f3dCF7e', decimals: 6, source: 'https://developers.circle.com/stablecoins/usdc-contract-addresses' },
  'PYUSD@eip155:1': { address: '0x6c3ea9036406852006290770BEdFcAbA0e23A0e8', decimals: 6, source: 'https://docs.paxos.com/guides/stablecoin/pyusd/mainnet' },
};

const L = (layer, items) => items.map(([symbol, name, note = '']) => ({ symbol, name, layer, note }));
export const ASSET_LAYERS = [
  ...L('Home koins', [['AFK', 'AfroKoin', 'Goods and bookings. Fixed 100,000 supply.'], ['GDK', 'GodKoin', 'Services and events. Fixed 100,000 supply.']]),
  ...L('Machine money', [['USDC', 'USD Coin', 'EIP-3009 gasless transfers; x402 default.'], ['PYUSD', 'PayPal USD'], ['USDe', 'Ethena USDe', 'Synthetic dollar; different risk from cash-backed stablecoins.'], ['BTC', 'Bitcoin'], ['WBTC', 'Wrapped Bitcoin']]),
  ...L('Compute', [['RENDER', 'Render'], ['AKT', 'Akash'], ['IO', 'io.net'], ['GENSYN', 'Gensyn', 'Network reference.']]),
  ...L('Intelligence', [['TAO', 'Bittensor'], ['ALPHA', 'Bittensor subnet alphas', 'Family of subnet tokens.'], ['NEAR', 'NEAR Protocol'], ['ICP', 'Internet Computer']]),
  ...L('Verifiable inference', [['VVV', 'Venice'], ['NIL', 'Nillion'], ['ARCIUM', 'Arcium'], ['EIGENAI', 'EigenAI', 'Network reference.'], ['OPENGRADIENT', 'OpenGradient']]),
  ...L('Data and oracles', [['GRASS', 'Grass'], ['VANA', 'Vana'], ['FIL', 'Filecoin'], ['WAL', 'Walrus'], ['DATA', 'Data token', 'Issuer identity to confirm before listing.'], ['LINK', 'Chainlink'], ['PYTH', 'Pyth']]),
  ...L('Agent frameworks', [['VIRTUAL', 'Virtuals Protocol'], ['FET', 'Artificial Superintelligence Alliance (FET/ASI)'], ['OLAS', 'Olas'], ['ELIZAOS', 'elizaOS']]),
  // Kept from the original Nucleus. These stay gated (licensed partners only); the blueprint's hard boundary keeps them off until audit, legal review and founder approval.
  ...L('Tokenized TradFi', [['RWA-UST', 'Tokenized U.S. Treasuries'], ['RWA-EQ', 'Tokenized equities'], ['RWA-ETF', 'Tokenized ETFs'], ['RWA-PC', 'Tokenized private credit'], ['PERP', 'Perpetual futures'], ['OPTION', 'Options'], ['PREDICT', 'Prediction markets']]),
];

export function assets(env = {}) {
  return ASSET_LAYERS.map(a => {
    const deployments = Object.entries(VERIFIED).filter(([k]) => k.startsWith(a.symbol + '@')).map(([k, v]) => ({ network: k.split('@')[1], ...v }));
    if (a.symbol === 'AFK' && env.AFK_ADDRESS) deployments.push({ network: env.NETWORK, address: env.AFK_ADDRESS, decimals: 18, source: 'AfroLedger deployment' });
    if (a.symbol === 'GDK' && env.GDK_ADDRESS) deployments.push({ network: env.NETWORK, address: env.GDK_ADDRESS, decimals: 18, source: 'AfroLedger deployment' });
    const home = a.layer === 'Home koins';
    const tradfi = a.layer === 'Tokenized TradFi';
    return {
      ...a, deployments,
      status: tradfi ? 'licensed-partner-required' : home ? (deployments.length ? 'live-on-' + env.NETWORK : 'not-deployed') : 'research/listing-pending',
      tradable: home && deployments.length > 0,
      price: null,
    };
  });
}

// Founding acceptors: the seven from the original Spending Economy concept, merged with the blueprint (page 05).
// The blueprint's five "first invite" businesses are street 1; the other two are street 2.
// None is presented as accepting koins until each has agreed in writing and terms are set.
const CATEGORY = {'rice-powersports': 'Powersports', 'exotic-bath': 'Bath & body', 'nonstop-beatz': 'Entertainment', 'ionna-photography': 'Creative services', 'hidden-hands': 'Live events', 'afro-bunny-racing': 'Motorsports', 'mainstream-masses': 'Media'};
export const MERCHANTS = [
  { slug: 'rice-powersports', name: 'Rice PowerSports', offers: 'Powersports goods and service', accepts: ['AFK', 'GDK'], street: 1, firstInvite: true },
  { slug: 'exotic-bath', name: 'Exotic Bath Company', offers: 'Bath and body goods', accepts: ['AFK', 'GDK'], street: 1, firstInvite: true },
  { slug: 'nonstop-beatz', name: 'Nonstop Beatz Entertainment', offers: 'DJ, events, music', accepts: ['GDK', 'AFK'], street: 1, firstInvite: true },
  { slug: 'ionna-photography', name: 'Ionna Photography & Graphics', offers: 'Photo, design, print', accepts: ['GDK', 'AFK'], street: 1, firstInvite: true },
  { slug: 'hidden-hands', name: 'Hidden Hands', offers: 'Events and live sales', accepts: ['GDK', 'AFK'], street: 1, firstInvite: true },
  { slug: 'afro-bunny-racing', name: 'Afro Bunny Racing', offers: 'Racing, events', accepts: ['GDK', 'AFK'], street: 2, firstInvite: false },
  { slug: 'mainstream-masses', name: 'Mainstream and the Masses Media', offers: 'Media, production', accepts: ['GDK', 'AFK'], street: 2, firstInvite: false },
].map(m => ({ ...m, image: `/merchants/${m.slug}.webp`, category: CATEGORY[m.slug], status: 'proposed-terms-pending', acceptingKoins: false, note: 'Founding acceptor, terms pending. Not accepting koins until a written agreement and terms are set.', sealed: false }));

export const DEED_CATEGORIES = [
  { id: 1, key: 'archive', name: 'Archive', note: 'Preserving family, neighborhood and cultural records.' },
  { id: 2, key: 'youth', name: 'Youth', note: 'Mentoring, training and youth programs.' },
  { id: 3, key: 'elders', name: 'Elders', note: 'Care, rides and support for elders.' },
  { id: 4, key: 'neighborhood', name: 'Neighborhood', note: 'Cleanups, repairs and block projects.' },
];

// Native machine listings: each maps to a contract in ../src.
export const NATIVE_LISTINGS = [
  { kind: 'gpu', name: 'H100 / B200 GPU-hour vouchers (spot and forward)', contract: 'ComputeVoucher.sol', standard: 'ERC-1155', status: 'contract-ready; providers needed', note: 'Forward delivery is a voucher with a delivery window, not a cash-settled derivative.' },
  { kind: 'model', name: 'Tokenized model weights with micro-royalties', contract: 'ModelRoyaltySplitter.sol', standard: 'ERC-721 license + splitter', status: 'contract-ready; rights verification needed' },
  { kind: 'agent', name: 'Audited autonomous agents to lease', contract: 'AgentRegistry.sol + TaskEscrow.sol', standard: 'ERC-8004-style KYA', status: 'contract-ready', note: 'Leasing agent labor only. Investing in agents is a security and stays gated.' },
  { kind: 'x402', name: 'x402 HTTP 402 pay-per-call APIs', contract: 'Worker /api/x402/*', standard: 'x402 v2', status: 'live-on-testnet when X402_PAY_TO is set' },
  { kind: 'session', name: 'ERC-4337 / ERC-7579 session keys with guardrails', contract: 'AgentSpendVault.sol', standard: 'ERC-7579-style', status: 'contract-ready' },
  { kind: 'mcp', name: 'MCP server and WebSocket order feed with JSON schemas', contract: 'Worker /mcp, /ws', standard: 'MCP 2025-06-18, JSON-RPC', status: 'built' },
  { kind: 'kya', name: 'KYA identity: code hash, accuracy, uptime, slashable stake', contract: 'AgentRegistry.sol', standard: 'ERC-8004 / DID', status: 'contract-ready' },
  { kind: 'escrow', name: 'Verifiable escrow: TEE/zkML attestation or optimistic dispute window', contract: 'TaskEscrow.sol', standard: 'EIP-191 attestation', status: 'contract-ready; attesters needed' },
  { kind: 'data', name: 'Data and oracle feeds with signed payloads', contract: 'Worker listings (data)', standard: 'signed JSON', status: 'listing type ready' },
  { kind: 'bounty', name: 'Agent labor bounties and escrow-backed service NFTs', contract: 'TaskEscrow.sol', standard: 'escrow + ERC-721 receipt', status: 'contract-ready' },
];

// Every requested rail, with an honest status. "built" = in this repo and tested.
export const RAILS = [
  { area: 'Agent payment rails', items: ['Granular spending limits', 'Sub-cent micro-transactions', 'Instant wallet-to-wallet settlement', 'x402 pay-per-call'], status: 'built', where: 'AgentSpendVault.sol, NucleusCheckout.sol, /api/x402' },
  { area: 'Goods & services checkout', items: ['QR checkout (EIP-681)', 'One-signature EIP-2612 permit pay', 'Refunds against receipts', 'Deed memory'], status: 'built', where: 'NucleusCheckout.sol, /api/pay-request' },
  { area: 'NFTs / digital assets', items: ['ERC-721/1155 listings', 'Model royalty splits', 'GPU-hour vouchers'], status: 'built', where: '/api/listings, ComputeVoucher.sol, ModelRoyaltySplitter.sol' },
  { area: 'NFTs / digital assets', items: ['"What this contract does" plain-language explainer with verification badge and explorer links'], status: 'built', where: '/api/contract/explain, MCP explain_contract' },
  { area: 'Token trading', items: ['Non-custodial swap hand-off (user wallet signs)', 'Intent board with solver quotes'], status: 'built; AFK/GDK need a liquidity pool before swaps route', where: '/api/swap, /api/intents' },
  { area: 'Institutional APIs', items: ['REST', 'WebSocket feed', 'MCP'], status: 'built', where: '/api, /ws, /mcp' },
  { area: 'Institutional APIs', items: ['FIX gateway', 'Aggregated market-maker liquidity'], status: 'licensed-partner-required', where: 'adapter interface in docs/NUCLEUS.md' },
  { area: 'Security', items: ['Non-custodial wallets', 'On-chain proof of reserves (treasury balances read live)'], status: 'built', where: '/api/reserves' },
  { area: 'Security', items: ['MPC/HSM qualified custody', 'Cross-chain bridging'], status: 'licensed-partner-required', where: 'docs/NUCLEUS.md' },
  { area: 'Compliance', items: ['Programmable jurisdiction permissions', 'Receipt CSV export for tax and audit'], status: 'built (permissions deny regulated products by default)', where: '/api/permissions, /api/receipts.csv' },
  { area: 'Compliance', items: ['KYC/AML screening', 'Filed tax returns'], status: 'licensed-partner-required', where: 'docs/NUCLEUS.md' },
  { area: 'Tokenized TradFi', items: ['Treasuries, equities, ETFs, private credit', 'Perps, options, prediction markets'], status: 'licensed-partner-required', where: 'catalog only' },
  { area: 'Mechanics', items: ['Intent routing with solver bots'], status: 'built', where: '/api/intents' },
  { area: 'Mechanics', items: ['Sablier / Superfluid streaming', 'Treasury rebalancing into yield stablecoins or BTC'], status: 'next-phase adapter', where: 'docs/NUCLEUS.md' },
  { area: 'Daily show', items: ['Axiom0 + Ollama daily script'], status: 'built (drafts need steward approval)', where: 'daily-show/, /api/show' },
];

// Jurisdiction gate. Regulated products stay off until a licensed partner and counsel sign off.
export const REGULATED = new Set(['RWA-UST', 'RWA-EQ', 'RWA-ETF', 'RWA-PC', 'PERP', 'OPTION', 'PREDICT']);
export function permission({ symbol, jurisdiction = 'US', kycPassed = false }) {
  if (REGULATED.has(symbol)) return { allowed: false, reason: 'licensed-partner-required', jurisdiction };
  if (['AFK', 'GDK', 'USDC', 'PYUSD'].includes(symbol)) return { allowed: true, reason: 'spend-and-transfer', jurisdiction, kycRequiredAbove: kycPassed ? null : '3000 USD per day' };
  return { allowed: false, reason: 'research/listing-pending', jurisdiction };
}
