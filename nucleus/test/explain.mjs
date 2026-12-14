import test from 'node:test';
import assert from 'node:assert/strict';
import { Interface, AbiCoder } from 'ethers';
import { explainContract, classify } from '../src/explain.mjs';

const I = new Interface(['function supportsInterface(bytes4) view returns (bool)', 'function name() view returns (string)', 'function symbol() view returns (string)', 'function totalSupply() view returns (uint256)', 'function owner() view returns (address)', 'function maxSupply() view returns (uint256)', 'function royaltyInfo(uint256,uint256) view returns (address,uint256)', 'function saleActive() view returns (bool)']);
const ADDR = '0x5555555555555555555555555555555555555555', OWNER = '0x6666666666666666666666666666666666666666';
function chain(answers, { impl = null, code = '0x60' } = {}) {
  return async (method, params) => {
    if (method === 'eth_getCode') return code;
    if (method === 'eth_getStorageAt') return AbiCoder.defaultAbiCoder().encode(['address'], [impl || '0x' + '0'.repeat(40)]);
    const tx = I.parseTransaction({ data: params[0].data });
    if (!tx) throw new Error('revert');
    const k = tx.name === 'supportsInterface' ? 'si:' + tx.args[0] : tx.name;
    if (!(k in answers)) throw new Error('revert');
    return I.encodeFunctionResult(tx.name, answers[k]);
  };
}
const fn = (name, m = 'nonpayable') => ({ type: 'function', name, stateMutability: m, inputs: [], outputs: [] });
const explorer = (verified, abi, name = 'Test') => async () => Response.json({ is_verified: verified, name, abi });

test('NFT with mutable art, uncapped supply bump and 5% royalties is explained in plain English', async () => {
  const rpc = chain({ 'si:0x80ac58cd': [true], 'si:0xd9b67a26': [false], 'si:0x2a55205a': [true], name: ['Kansas City Nights'], symbol: ['KCN'], totalSupply: [1200n], owner: [OWNER], maxSupply: [10000n], royaltyInfo: [OWNER, 500n], saleActive: [true] });
  const x = await explainContract({ address: ADDR, network: 'eip155:84532', rpc, fetcher: explorer(true, [fn('setBaseURI'), fn('mint', 'payable'), fn('setMaxSupply'), fn('setDefaultRoyalty'), fn('withdraw'), fn('balanceOf', 'view')]) });
  assert.equal(x.standard, 'ERC-721'); assert.equal(x.verified, true); assert.equal(x.name, 'Kansas City Nights');
  assert.match(x.summary, /^Kansas City Nights \(KCN\) is a standard ERC-721 NFT collection/);
  assert.match(x.summary, /1200 have been minted out of a maximum of 10000/);
  assert.match(x.summary, /admin can change the metadata link/);
  const q = t => x.points.find(p => p.question === t);
  assert.match(q('Can the creator change the art later?').answer, /setBaseURI/);
  assert.match(q('How do royalties work?').answer, /5% of each sale.*An admin can change this \(setDefaultRoyalty\)/);
  assert.equal(q('Is minting open?').answer, 'Yes, minting is currently open.');
  assert.ok(x.redFlags.some(f => /raise the maximum supply/.test(f)));
  assert.equal(x.steps.functionsRead, 6); assert.equal(x.steps.translated, true);
  assert.match(x.explorer.blockscout, /^https:\/\/base-sepolia\.blockscout\.com\/address\/0x5555/);
  assert.match(x.disclaimer, /Always check the verified source code/);
});

test('unverified upgradeable contract is flagged, rescue functions are not mistaken for theft', async () => {
  const rpc = chain({ 'si:0x80ac58cd': [false], 'si:0xd9b67a26': [true], 'si:0x2a55205a': [false], owner: [OWNER] }, { impl: '0x7777777777777777777777777777777777777777' });
  const x = await explainContract({ address: ADDR, network: 'eip155:84532', rpc, fetcher: explorer(false, []) });
  assert.equal(x.standard, 'ERC-1155'); assert.equal(x.upgradeable, true); assert.equal(x.explorer.verified, 'Not verified');
  assert.ok(x.redFlags.includes('Source code is not verified on the explorer.'));
  assert.ok(x.redFlags.some(f => /Upgradeable/.test(f)));
  const c = classify([fn('rescueERC20'), fn('adminTransfer'), fn('setBlacklist')]);
  assert.deepEqual([c.rescue, c.force, c.block], [['rescueERC20'], ['adminTransfer'], ['setBlacklist']]);
});

test('bad input is rejected clearly', async () => {
  await assert.rejects(explainContract({ address: 'nope', network: 'eip155:84532', rpc: chain({}) }), /not a valid address/);
  await assert.rejects(explainContract({ address: ADDR, network: 'eip155:84532', rpc: chain({}, { code: '0x' }) }), /no contract at this address/);
  await assert.rejects(explainContract({ address: ADDR, network: 'eip155:1', rpc: chain({}) }), /unsupported network/);
});
