// AFROLEDGER Master Marketplace Blueprint, as data.
// The Nucleus homepage, /api/blueprint and the MCP "blueprint" tool all read from here,
// so the site says exactly what the blueprint says and nothing more.
// Source document: /blueprint.pdf (afroledger-master-marketplace-blueprint.pdf).

export const STATUS =
  'Status: design blueprint. Not deployed, not independently audited, and not open for real money. ' +
  'Test tokens are for rehearsal and have no monetary value.';

export const HERO = {
  eyebrow: 'AFROLEDGER · Master blueprint',
  title: 'The Marketplace Built Around the Deed',
  lead: 'An economy for enslaved descendants, where verified good deeds earn rewards people can actually spend.',
  motto: ['Do', 'Verify', 'Earn', 'Spend', 'Thrive'],
  summary: 'One master design joining the community spending loop, Shop and Creators, and a gated AI-economy engine.',
};

export const LOOP = {
  title: 'The loop is the marketplace',
  lead: 'Most crypto marketplaces begin with trading. AFROLEDGER begins with service. That difference governs every screen, contract and policy in this blueprint.',
  steps: [
    { n: 1, name: 'Need', text: 'An organization posts a real need.' },
    { n: 2, name: 'Deed', text: 'A member claims and completes it.' },
    { n: 3, name: 'Proof', text: 'A human reviewer verifies the evidence.' },
    { n: 4, name: 'Reward', text: 'The approved deed earns under published rules.' },
    { n: 5, name: 'Spend', text: 'Koins move through businesses and creators.' },
  ],
  different: 'The deed board creates earning opportunities, the directory creates places to spend, and beacons connect the digital ledger to physical places. Reputation comes from verified service, not speculation.',
  refuses: 'Not a price-first casino, not a custodian by default, and not a promise machine. No price, return or reward amount is promised in this blueprint.',
  principle: 'Usefulness first. Liquidity, if ever approved, comes after the economy is real and counsel has cleared it.',
};

// state: what the Nucleus does with each door today.
//   rehearsal = open on Base Sepolia with test koins; gated = visible, writes limited to rehearsal; closed = off.
export const DOORS = [
  { key: 'community', name: 'Community', who: 'Members, reviewers, trainers', what: 'Deed board, wallet, training, receipts, reputation', opens: 'Test rehearsal first', state: 'rehearsal', stateLabel: 'Open for test rehearsal' },
  { key: 'commerce', name: 'Commerce', who: 'Businesses and creators', what: 'Directory, checkout, escrow, royalties, dashboards', opens: 'After policy and gates', state: 'gated', stateLabel: 'Rehearsal previews only; opens after policy and gates' },
  { key: 'ai', name: 'AI economy', who: 'Approved agents and providers', what: 'Machine payments, compute, models, intents, streams', opens: 'Last, behind audit and legal', state: 'closed', stateLabel: 'Closed until audit and legal review' },
];

export const FOUNDATION = [
  { name: 'Identity and consent', text: 'Member, merchant, reviewer and agent roles stay distinct. Personal information stays off-chain where possible; only necessary proofs and roots belong on a ledger.' },
  { name: 'Ledger and evidence', text: 'AFROLEDGER deed records, decision history and receipts tell one auditable story without exposing private details.' },
  { name: 'Payments', text: 'Wallet-to-wallet payment by QR code, with near-field communication (NFC) as a later convenience. GDK and AFK integration is proposed work, not present in Marketplace v0.1.' },
  { name: 'Trust services', text: 'Human review, guardian oversight, compliance screening where legally required, transparency reporting and incident controls.' },
];

export const BUILD_RECEIPT = 'The v0.1 engine passed its author\'s local suites, 16 of 16 contract tests and 15 of 15 service tests. That is a build receipt, not an independent audit.';

export const MEMBERS = {
  title: 'High-end means made with respect',
  lead: 'A genesis member should never need to understand blockchain vocabulary to do a good deed, see it verified, or pay a participating business.',
  steps: [
    { n: '01', name: 'Find a deed', text: 'Search by place, skill, time and accessibility. Each posting names the organization, the need, the evidence required and the reviewer.' },
    { n: '02', name: 'Prove it simply', text: 'Guided evidence submission, plain-language status, and a human decision with reasons. Appeals have a named path.' },
    { n: '03', name: 'Pay in person', text: 'Hidden Hands-style beacons can signal, with permission, that a nearby business accepts koins. QR checkout shows exactly what will happen before confirmation.' },
    { n: '04', name: 'Keep the story', text: 'Receipts connect spending to the member\'s own record. Genesis standing and service history are visible only under the member\'s privacy choices.' },
  ],
  access: [
    'Large type, voice-friendly flows and modest-phone performance.',
    'Offline-capable browsing and queued drafts, with clear warnings when a transaction has not settled.',
    'Trainer mode, scam drills and teach-back checks for the genesis group.',
    'Recovery education before real value: what the platform can help with, and what no one can reverse.',
  ],
};

export const COMMERCE = {
  title: 'Spending power with a local address',
  shop: 'A verified directory of Black-owned and community businesses, searchable by map and category. Listings show what is offered, accepted payment methods and terms in plain language.',
  escrow: 'Escrow is reserved for services and shipped goods where both sides need protection. Ordinary in-person payment stays direct.',
  creators: 'Music, art and media with creator-set royalty rules designed to be enforced on supported resales. Rights, licenses and what a buyer actually receives must be stated before purchase.',
  events: 'Hidden Hands event sales can become a live doorway, subject to artist control and opt-in agreements.',
  circleNote: 'Rice PowerSports, Exotic Bath Company, Nonstop Beatz Entertainment, Ionna Photography & Graphics and Hidden Hands are natural candidates to invite first. None should be presented as accepting koins until each has agreed in writing and terms are set.',
  tools: [
    { name: 'Onboarding', rule: 'Verify the business, owner authority, payout wallet and customer terms.' },
    { name: 'Dashboard', rule: 'Sales, escrow state, refunds, receipts and tax exports without exposing member private data.' },
    { name: 'Settlement', rule: 'Hold or spend onward in the network; any conversion service waits for legal review and licensed partners where required.' },
    { name: 'Disputes', rule: 'Evidence, deadlines, human decision and appeal. No silent confiscation.' },
  ],
};

export const AI_ECONOMY = {
  title: 'An AI economy, kept behind its gates',
  lead: 'Marketplace v0.1 reaches beyond a shop: machine-native payments and markets for compute and digital work. The master design keeps that ambition and disciplines its order.',
  parts: [
    { name: 'Agent rails', text: 'x402 pay-per-request, smart accounts with session-key spend limits, Model Context Protocol (MCP) tools, intents and payment streams.' },
    { name: 'Know-Your-Agent', text: 'An agent has an accountable owner, scoped permissions, spending caps, revocation and a public activity record appropriate to its role.' },
    { name: 'Useful markets', text: 'Graphics processing unit (GPU) hours, model royalty streams, audited agent leases and digital services with delivery proofs.' },
    { name: 'Venue services', text: 'Order matching, WebSocket and Financial Information eXchange (FIX) interfaces, compliance and tax engines, proof of reserves and a daily show.' },
  ],
  boundary: 'Hard boundary: derivatives, prediction markets, real-world-asset securities, custody and any real-money exchange remain off unless independent audit, legal review and explicit founder approval say otherwise. Synthetic test liquidity is never presented as a market price.',
  prize: 'The prize is not another exchange. It is a community economy whose later machine layer lets approved agents buy compute, license work and pay creators under human-set limits.',
};

export const TRUST = {
  title: 'Verify the deed. Protect the person.',
  pillars: [
    { name: 'No custody by default', text: 'Members control their wallets. Escrow is explicit, time-bounded and visible. The platform never asks for a seed phrase.' },
    { name: 'Separated powers', text: 'Deployer, governor and guardian are separate roles. The guardian is never the governor. Emergency pause powers are narrow, logged and reviewed.' },
    { name: 'Privacy by design', text: 'Names and sensitive evidence stay off public ledgers. Reviewers see what a decision requires, not a person\'s whole life.' },
    { name: 'Public transparency', text: 'Fixed supply of 100,000 GDK and 100,000 AFK, published allocation once decided, treasury movements, contract addresses and incident reports.' },
  ],
  controls: [
    'Independent smart-contract audit and remediation, then re-test.',
    'Legal review of token, marketplace, tax, consumer-protection and money-transmission questions.',
    'Compliance screening proportionate to the venue and required by law, with human appeal.',
    'Rate limits, replay protection, session-key caps, monitoring and a rehearsed incident plan.',
    'Accessibility and fraud testing with genesis members, not only developers.',
  ],
  receiptNote: 'Internal test receipts show code behaved as its authors expected in a local environment. They do not close the audit or legal gates.',
};

export const PHASES = [
  { n: 1, name: 'Rehearse', build: 'Base Sepolia test tokens, genesis wallets, deed board and QR checkout', exit: 'Members complete the loop; bugs logged' },
  { n: 2, name: 'Decide', build: 'Allocation, fees, merchant terms, privacy and dispute policy', exit: 'Signed founder decisions' },
  { n: 3, name: 'Assure', build: 'Independent audit and legal review in parallel', exit: 'Findings fixed or accepted in writing' },
  { n: 4, name: 'Launch loop', build: 'Only if gates clear: live ledger, confirmed acceptors, Shop', exit: 'Published addresses and runbook' },
  { n: 5, name: 'Extend', build: 'Beacons, Creators, escrow, then approved agent rails', exit: 'Separate gate review per venue' },
];

export const DECISIONS = [
  { key: 'allocation', text: 'Allocation and governance: the 60/20/10/10 draft is not decided.' },
  { key: 'merchants', text: 'Which businesses are invited first, and on what written terms.' },
  { key: 'fees', text: 'Marketplace fees, escrow rules and who hears appeals.' },
  { key: 'privacy', text: 'What member information is public, private or reviewer-only.' },
  { key: 'trading', text: 'Whether any trading pool is ever wanted, after usefulness and legal clearance.' },
];

export const CLOSING = 'The master marketplace is not the biggest pile of features. It is one disciplined economy: community at the front, commerce in the middle, machines in the engine room, and gates on every door.';

// Gates that must close before Phase 4. Stewards record progress in settings (key gate_<name> = open|closed);
// nothing on the site changes behavior until the founder flips them and redeploys with mainnet values.
export const GATES = [
  { key: 'founder_decisions', name: 'Signed founder decisions (Phase 2)' },
  { key: 'independent_audit', name: 'Independent smart-contract audit (Phase 3)' },
  { key: 'legal_review', name: 'Legal review (Phase 3)' },
];

export function blueprint(settings = {}) {
  const phase = Math.min(5, Math.max(1, Number(settings.blueprint_phase) || 1));
  return {
    source: '/blueprint.pdf',
    status: STATUS,
    hero: HERO, loop: LOOP, doors: DOORS, foundation: FOUNDATION, buildReceipt: BUILD_RECEIPT,
    members: MEMBERS, commerce: COMMERCE, aiEconomy: AI_ECONOMY, trust: TRUST,
    phases: PHASES.map(p => ({ ...p, state: p.n < phase ? 'done' : p.n === phase ? 'current' : 'later' })),
    currentPhase: phase,
    gates: GATES.map(g => ({ ...g, status: settings['gate_' + g.key] === 'closed' ? 'closed' : 'open' })),
    decisions: DECISIONS.map(d => ({ ...d, status: settings['decision_' + d.key] === 'decided' ? 'decided' : 'open' })),
    closing: CLOSING,
  };
}

// Listing kinds per door. Community/Commerce kinds may be listed for rehearsal; AI-economy kinds stay closed.
export const REHEARSAL_KINDS = ['good', 'service', 'nft', 'digital'];
export const AI_KINDS = ['model', 'gpu', 'agent', 'data'];
export const AI_DOOR_CLOSED = 'The AI economy door is closed. It opens last, behind independent audit and legal review.';
export const TRADING_CLOSED = 'Token trading is off. Whether any trading pool is ever wanted is an open founder decision, after usefulness and legal clearance.';
