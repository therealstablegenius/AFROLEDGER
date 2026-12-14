import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewListing, parseGuard, checkShow, factsShow, scheduleFor, OPERATORS, LIMITS, CRONS } from '../src/autopilot.mjs';
import { SETTINGS, can } from '../src/admin.mjs';

const base = { title: 'Hand-made leather wallet', description: 'Stitched in Kansas City. Ships in 3 days.', price_atomic: '25000000000000000000', token: 'AFK', royalty_bps: 0 };

test('reviewer approves a clean listing from an active member', () => {
  assert.equal(reviewListing(base, { sellerStatus: 'active' }).decision, 'approve');
});

test('reviewer rejects investment claims, prohibited items, phishing and off-site deals', () => {
  for (const d of ['Guaranteed returns of 20% APY', 'Presale tokens, 100x soon', 'Replica designer bags, counterfeit', 'DM me your seed phrase to verify', 'Message me on t.me/dealz']) {
    const v = reviewListing({ ...base, description: d }, {});
    assert.equal(v.decision, 'reject', d);
  }
  assert.equal(reviewListing({ ...base, price_atomic: '0' }, {}).decision, 'reject');
  assert.equal(reviewListing(base, { sellerStatus: 'suspended' }).decision, 'reject');
  assert.equal(reviewListing(base, { requireMember: true, sellerStatus: 'none' }).decision, 'reject');
  assert.equal(reviewListing(base, { ai: { safe: false, categories: ['S2'] } }).decision, 'reject');
});

test('reviewer does not trip on ordinary words', () => {
  for (const d of ['Glue guns and craft kits', 'Garbage dumps hauling service', 'Return policy: 7 days', 'Options include small, medium and large']) {
    assert.equal(reviewListing({ ...base, description: d }, {}).decision, 'approve', d);
  }
});

test('reviewer uses the contract explainer for NFTs', () => {
  const nft = { ...base, contract: '0x' + '1'.repeat(40) };
  assert.equal(reviewListing(nft, { explain: { standard: 'ERC-721', verified: true, redFlags: [] } }).decision, 'approve');
  assert.equal(reviewListing(nft, { explain: { standard: 'ERC-721', verified: false, redFlags: ['Source code is not verified on the explorer.'] } }).decision, 'hold');
  assert.equal(reviewListing(nft, { explain: { standard: 'ERC-721', verified: true, redFlags: ['Mint function with no maximum supply found: unlimited minting may be possible.'] } }).decision, 'reject');
  assert.equal(reviewListing(nft, { explain: null }).decision, 'hold');
  assert.equal(reviewListing({ ...base, royalty_bps: 2000 }, {}).decision, 'hold');
});

test('Llama Guard output parsing', () => {
  assert.deepEqual(parseGuard({ response: 'safe' }), { safe: true, categories: [] });
  assert.deepEqual(parseGuard({ response: 'unsafe\nS2,S9' }), { safe: false, categories: ['S2', 'S9'] });
  assert.equal(parseGuard({ response: '' }), null);
  assert.equal(parseGuard({ response: 'maybe' }), null);
});

test('show checks: facts-only episode passes; invented prices, links and advice fail', () => {
  const f = { day: '2026-12-13', network: 'eip155:84532', liveByKind: { good: 4, nft: 2 }, live: 6, newListings: 1, openIntents: 3, quotes24h: 12, members: 19, genesis: 19, genesisCap: 25 };
  const ep = factsShow(f);
  assert.deepEqual(checkShow(ep, f), { ok: true, problems: [] });
  assert.ok(!checkShow(ep + '\nAFK is trading at $4.20 today.', f).ok);
  assert.ok(!checkShow(ep + '\nVisit https://example.com', f).ok);
  assert.ok(!checkShow(ep + '\nBuy now before it moons.', f).ok);
  assert.ok(!checkShow(ep.replace('12 quotes', '480 quotes'), f).ok, 'numbers must come from the facts');
  assert.ok(!checkShow('Opening: hi. Closing: bye.', f).ok, 'too short');
});

test('schedule: fast cron runs reviewer, reports, watchdog; hourly adds show (13-16 UTC) and digest (23 UTC)', () => {
  assert.deepEqual(scheduleFor(CRONS.fast), ['reviewer', 'reports', 'watchdog']);
  assert.deepEqual(scheduleFor(CRONS.hourly, new Date('2026-12-13T08:23:00Z')), ['janitor']);
  assert.deepEqual(scheduleFor(CRONS.hourly, new Date('2026-12-13T13:23:00Z')), ['janitor', 'show']);
  assert.deepEqual(scheduleFor(CRONS.hourly, new Date('2026-12-13T23:23:00Z')), ['janitor', 'digest']);
  assert.deepEqual(scheduleFor('0 0 * * *'), []);
});

test('autopilot switches exist, default on, and only stewards can force a run', () => {
  for (const op of Object.values(OPERATORS)) if (op.setting) assert.equal(SETTINGS[op.setting].def, '1', op.setting);
  assert.equal(SETTINGS.autopilot.def, '1');
  assert.ok(SETTINGS.autopilot_report_threshold.check('3') && !SETTINGS.autopilot_report_threshold.check('0'));
  assert.ok(can('viewer', 'autopilot.read') && !can('moderator', 'autopilot.run') && can('steward', 'autopilot.run'));
  assert.ok(LIMITS.some(l => /never moves funds/i.test(l)) && LIMITS.some(l => /admins/i.test(l)));
});
