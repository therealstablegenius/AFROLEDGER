import test from 'node:test';
import assert from 'node:assert/strict';
import { Wallet, verifyMessage } from 'ethers';
import { message,walletOf } from '../src/worker.mjs';
test('wallet challenge binds origin, action, wallet, chain, nonce and expiration',async()=>{
 const w=Wallet.createRandom(), a=walletOf(w.address), c=message('https://afroledger.org',a,'a'.repeat(64),'register',1000,1300);
 const sig=await w.signMessage(c);
 assert.equal(walletOf(verifyMessage(c,sig)),a);
 assert.notEqual(walletOf(verifyMessage(c.replace('register','login'),sig)),a);
 assert.notEqual(walletOf(verifyMessage(c.replace('afroledger.org','example.org'),sig)),a);
 assert.match(c,/Chain ID: 84532/);assert.match(c,/does not transfer funds/);
});
test('invalid and zero wallets rejected',()=>{assert.equal(walletOf('bad'),null);assert.equal(walletOf('0x'+'0'.repeat(40)),null)});
