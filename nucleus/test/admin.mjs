import { test } from 'node:test';
import assert from 'node:assert/strict';
import { can, PERMS, ROLES, SETTINGS, csvRows, resolveAdmin, writeGate } from '../src/admin.mjs';

test('admin roles: each role can do its own work and nothing above it', () => {
  assert.ok(can('viewer', 'overview.read') && !can('viewer', 'listings.moderate'));
  assert.ok(can('support', 'reports.close') && !can('support', 'listings.moderate'));
  assert.ok(can('moderator', 'listings.moderate') && !can('moderator', 'listings.delete') && !can('moderator', 'shows.publish'));
  assert.ok(can('steward', 'shows.publish') && can('steward', 'members.manage') && !can('steward', 'settings.write') && !can('steward', 'admins.manage'));
  for (const p of Object.keys(PERMS)) assert.ok(can('owner', p), 'owner can ' + p);
  assert.ok(!can('owner', 'made.up') && !can('nobody', 'overview.read'));
  assert.deepEqual(ROLES, ['viewer', 'support', 'moderator', 'steward', 'owner']);
});

test('admin settings validate values', () => {
  assert.ok(SETTINGS.listings_paused.check('1') && !SETTINGS.listings_paused.check('yes'));
  assert.ok(SETTINGS.genesis_cap.check('25') && !SETTINGS.genesis_cap.check('0') && !SETTINGS.genesis_cap.check('-1'));
  assert.ok(SETTINGS.session_hours.check('8') && !SETTINGS.session_hours.check('48'));
  assert.ok(SETTINGS.site_notice.check('') && !SETTINGS.site_notice.check('x'.repeat(281)));
  assert.equal(SETTINGS.genesis_cap.def, '25');
});

test('audit CSV neutralises spreadsheet formulas', () => {
  const out = csvRows(['id', 'action', 'detail'], [{ id: 1, action: '=HYPERLINK("x")', detail: '@SUM(1)' }]);
  assert.match(out, /"'=HYPERLINK\(""x""\)"/);
  assert.match(out, /"'@SUM\(1\)"/);
});

test('steward token signs in as owner; wrong or missing tokens do not', async () => {
  const env = { STEWARD_TOKEN: 's3cret-token' };
  const req = t => new Request('https://x/api/admin/me', { headers: t ? { authorization: 'Bearer ' + t } : {} });
  assert.equal((await resolveAdmin(req('s3cret-token'), env)).role, 'owner');
  assert.equal(await resolveAdmin(req('s3cret-tokeN'), env), null);
  assert.equal(await resolveAdmin(req(''), env), null);
  assert.equal(await resolveAdmin(req('s3cret-token'), {}), null);
});

function fakeDb({ settings = {}, member = null } = {}) {
  return { prepare(sql) { return { bind() { return this; }, async all() { return { results: Object.entries(settings).map(([key, value]) => ({ key, value })) }; }, async first() { return /FROM members/.test(sql) ? member : null; } }; } };
}
test('kill switches and suspensions gate public writes', async () => {
  assert.equal(await writeGate({ DB: fakeDb() }, '0xabc', 'listing'), null);
  assert.equal((await writeGate({ DB: fakeDb({ settings: { listings_paused: '1' } }) }, '0xabc', 'listing')).status, 503);
  assert.equal(await writeGate({ DB: fakeDb({ settings: { listings_paused: '1' } }) }, '0xabc', 'intent'), null);
  assert.equal((await writeGate({ DB: fakeDb({ settings: { intents_paused: '1' } }) }, '0xabc', 'quote')).status, 503);
  assert.equal((await writeGate({ DB: fakeDb({ member: { status: 'suspended' } }) }, '0xabc', 'intent')).status, 403);
  assert.equal((await writeGate({ DB: fakeDb({ settings: { require_member_to_list: '1' } }) }, '0xabc', 'listing')).status, 403);
  assert.equal(await writeGate({ DB: fakeDb({ settings: { require_member_to_list: '1' }, member: { status: 'active' } }) }, '0xabc', 'listing'), null);
});
