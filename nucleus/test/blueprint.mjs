import test from 'node:test';
import assert from 'node:assert/strict';
import { blueprint, DOORS, PHASES, DECISIONS, REHEARSAL_KINDS, AI_KINDS } from '../src/blueprint.mjs';
import { MERCHANTS, ASSET_LAYERS } from '../src/catalog.mjs';
import { html } from '../src/page.mjs';
import { DeedBoard } from '../src/master/board.js';
import { deedDetails } from '../src/master/auth.js';

test('blueprint: three doors, five phases, five open decisions, phase 1 current by default', () => {
  const b = blueprint({});
  assert.deepEqual(DOORS.map(d => d.state), ['rehearsal', 'gated', 'closed']);
  assert.equal(PHASES.length, 5); assert.equal(b.currentPhase, 1);
  assert.equal(b.phases[0].state, 'current');
  assert.ok(b.decisions.every(d => d.status === 'open')); assert.equal(DECISIONS.length, 5);
  assert.ok(b.gates.every(g => g.status === 'open'));
  assert.equal(blueprint({ blueprint_phase: '3', gate_legal_review: 'closed' }).phases[1].state, 'done');
});

test('merged: all seven founding acceptors kept, the blueprint five marked first invite, none accepting koins', () => {
  assert.equal(MERCHANTS.length, 7);
  assert.deepEqual(MERCHANTS.filter(m => m.firstInvite).map(m => m.name), ['Rice PowerSports', 'Exotic Bath Company', 'Nonstop Beatz Entertainment', 'Ionna Photography & Graphics', 'Hidden Hands']);
  assert.ok(MERCHANTS.some(m => m.name === 'Afro Bunny Racing') && MERCHANTS.some(m => m.name === 'Mainstream and the Masses Media'));
  assert.ok(MERCHANTS.every(m => m.acceptingKoins === false));
});

test('merged: tokenized TradFi layer restored (gated), AI kinds still defined', () => {
  assert.ok(ASSET_LAYERS.some(a => /PERP|RWA/.test(a.symbol)));
  assert.ok(AI_KINDS.every(k => !REHEARSAL_KINDS.includes(k)));
});

test('homepage renders every blueprint section, the January 12 path and every original tab', () => {
  const h = html({ NETWORK: 'eip155:84532' }, blueprint({}));
  for (const t of ['The Marketplace Built Around the Deed', 'The loop is the marketplace', 'One architecture, three doors', 'High-end means made with respect', 'Spending power with a local address', 'An AI economy, kept behind its gates', 'Verify the deed. Protect the person.', 'Earn each door before opening it']) assert.ok(h.includes(t), t);
  for (const t of ['Genesis onboarding', 'join.afroledger.org/join-ledger', 'Token trading', 'NFTs &amp; digital', 'Agents &amp; machine', 'AI asset layers', 'Reserves &amp; receipts', 'Daily show', 'Steward', 'Enter as member', 'id="swapform"', 'id="intentform"']) assert.ok(h.includes(t), t);
});

test('deed board: postings name org, evidence and reviewer; rejections need reasons; one appeal to a different reviewer', () => {
  const b = new DeedBoard();
  const org = '0x' + '1'.repeat(40), mem = '0x' + '2'.repeat(40), r1 = '0x' + '3'.repeat(40), r2 = '0x' + '4'.repeat(40);
  assert.throws(() => b.postDeed({ orgId: org, title: 'x', category: 'youth-mentoring', rewardAmount: 1, evidenceRequired: 'photo' }), /organization/);
  const d = b.postDeed({ orgId: org, orgName: 'Block Club', title: 'Mentor', category: 'youth-mentoring', rewardAmount: 5, evidenceRequired: 'sign-in sheet', reviewerName: 'J. Smith', skill: 'tutoring', when: 'Saturday', accessibility: 'wheelchair access', location: 'Prospect' });
  assert.equal(d.orgName, 'Block Club'); assert.equal(d.reviewerName, 'J. Smith');
  assert.equal(b.listDeeds({ skill: 'tutor', place: 'prospect', when: 'sat', accessibility: 'wheel' }).length, 1);
  assert.equal(b.listDeeds({ skill: 'driving' }).length, 0);
  b.claim(d.id, { memberWallet: mem }); b.submit(d.id, { memberWallet: mem, evidenceNote: 'done' });
  assert.throws(() => b.reject(d.id, { reviewerId: r1 }), /reason/);
  b.reject(d.id, { reviewerId: r1, reason: 'sheet missing' });
  assert.equal(b.publicDeed(d.id).decisionReason, 'sheet missing');
  b.appeal(d.id, { memberWallet: mem, reason: 'sheet attached now' });
  assert.throws(() => b.verify(d.id, { reviewerId: r1 }), /different reviewer/);
  b.verify(d.id, { reviewerId: r2, reason: 'sheet found' });
  assert.equal(b.recordReward(d.id).amount, 5);
  assert.deepEqual(Object.keys(deedDetails('appeal', { reason: 'x' })), ['reason']);
});
