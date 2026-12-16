const assert = require('node:assert/strict');
const { test } = require('node:test');
const { BrowserProvider, ContractFactory, Wallet, id, parseEther, getBytes, keccak256, AbiCoder, Signature } = require('ethers');
const ganache = require('ganache');
const { compile } = require('../scripts/compile.cjs');

const compiled = compile();
const abi = AbiCoder.defaultAbiCoder();

async function deploy(name, signer, ...args) {
    const artifact = compiled[name + '.sol'][name];
    return (await new ContractFactory(artifact.abi, artifact.evm.bytecode.object, signer).deploy(...args)).waitForDeployment();
}

async function setup(t) {
    const rpc = ganache.provider({ chain: { chainId: 84532 }, logging: { quiet: true } });
    t.after(() => rpc.disconnect());
    const provider = new BrowserProvider(rpc);
    const s = [];
    for (let i = 0; i < 8; i++) s.push(await provider.getSigner(i));
    const [treasury, steward, guardian, member, merchant, agentOwner, agentOperator, other] = s;
    const now = (await provider.getBlock('latest')).timestamp;
    const schedule = { beneficiary: other.address, start: now, cliff: now + 100, end: now + 200 };
    const gdk = await deploy('GodKoin', treasury, treasury.address, id('genesis GDK'), schedule);
    const afk = await deploy('AfroKoin', treasury, treasury.address, id('genesis AFK'), schedule);
    const keys = Object.values(rpc.getInitialAccounts()).map(a => a.secretKey);
    const warp = async seconds => {
        await rpc.request({ method: 'evm_increaseTime', params: [seconds] });
        await rpc.request({ method: 'evm_mine', params: [] });
    };
    return { rpc, provider, treasury, steward, guardian, member, merchant, agentOwner, agentOperator, other, gdk, afk, keys, warp };
}

test('Nucleus checkout pays sealed merchants wallet-to-wallet, once per ref, and never holds funds', async t => {
    const { steward, guardian, member, merchant, treasury, gdk, afk, keys } = await setup(t);
    const checkout = await deploy('NucleusCheckout', steward, steward.address, guardian.address);
    const nonstop = id('nonstop-beatz');
    await (await gdk.transfer(member.address, parseEther('100'))).wait();
    await (await gdk.connect(member).approve(checkout, parseEther('100'))).wait();
    await assert.rejects(checkout.connect(member).pay.staticCall(nonstop, gdk, parseEther('10'), id('r1'), id('deed'), 1), /merchant not sealed/);
    await (await checkout.connect(steward).setMerchant(nonstop, merchant.address, true, parseEther('50'))).wait();
    await assert.rejects(checkout.connect(member).pay.staticCall(nonstop, gdk, parseEther('10'), id('r1'), id('deed'), 1), /token not accepted/);
    await (await checkout.connect(steward).setToken(gdk, true)).wait();
    await assert.rejects(checkout.connect(member).pay.staticCall(nonstop, gdk, parseEther('60'), id('r1'), id('deed'), 1), /over merchant limit/);
    const tx = await (await checkout.connect(member).pay(nonstop, gdk, parseEther('10'), id('r1'), id('deed'), 1)).wait();
    assert.equal(await gdk.balanceOf(merchant.address), parseEther('10'));
    assert.equal(await gdk.balanceOf(checkout), 0n);
    assert.equal(checkout.interface.parseLog(tx.logs.at(-1)).name, 'Receipt');
    await assert.rejects(checkout.connect(member).pay.staticCall(nonstop, gdk, parseEther('10'), id('r1'), id('deed'), 1), /already paid/);
    // Guardian can pause but not resume.
    await (await checkout.connect(guardian).setPaused(true)).wait();
    await assert.rejects(checkout.connect(member).pay.staticCall(nonstop, gdk, parseEther('1'), id('r2'), id('deed'), 1), /paused/);
    await assert.rejects(checkout.connect(guardian).setPaused.staticCall(false), /not allowed/);
    await (await checkout.connect(steward).setPaused(false)).wait();
    // Merchant refund goes straight back to the payer against a known receipt.
    await (await gdk.connect(merchant).approve(checkout, parseEther('10'))).wait();
    await assert.rejects(checkout.connect(merchant).refund.staticCall(nonstop, member.address, gdk, parseEther('10'), id('nope')), /unknown receipt/);
    await (await checkout.connect(merchant).refund(nonstop, member.address, gdk, parseEther('10'), id('r1'))).wait();
    assert.equal(await gdk.balanceOf(member.address), parseEther('100'));
    // One-signature EIP-2612 checkout with AFK.
    await (await checkout.connect(steward).setToken(afk, true)).wait();
    await (await afk.connect(treasury).transfer(member.address, parseEther('5'))).wait();
    const deadline = Math.floor(Date.now() / 1000) + 3600;
    const network = await member.provider.getNetwork();
    const memberWallet = new Wallet(keys[3]);
    assert.equal(memberWallet.address, member.address);
    const sig = Signature.from(await memberWallet.signTypedData(
        { name: 'AFROKOIN', version: '1', chainId: network.chainId, verifyingContract: await afk.getAddress() },
        { Permit: [{ name: 'owner', type: 'address' }, { name: 'spender', type: 'address' }, { name: 'value', type: 'uint256' }, { name: 'nonce', type: 'uint256' }, { name: 'deadline', type: 'uint256' }] },
        { owner: member.address, spender: await checkout.getAddress(), value: parseEther('5'), nonce: 0, deadline }
    ));
    await (await checkout.connect(member).payWithPermit(nonstop, afk, parseEther('5'), id('r3'), id('deed'), 2, deadline, sig.v, sig.r, sig.s)).wait();
    assert.equal(await afk.balanceOf(merchant.address), parseEther('5'));
});

test('agent session keys obey expiry, token whitelist, counterparty list, per-tx and refilling hourly limits', async t => {
    const { provider, treasury, agentOwner, agentOperator, merchant, other, gdk, warp } = await setup(t);
    const vault = await deploy('AgentSpendVault', agentOwner, agentOwner.address);
    await (await gdk.connect(treasury).transfer(await vault.getAddress(), parseEther('1000'))).wait();
    const key = agentOperator;
    const now = (await provider.getBlock('latest')).timestamp;
    await assert.rejects(vault.connect(key).spend.staticCall(gdk, merchant.address, 1n, id('m')), /session inactive/);
    await (await vault.connect(agentOwner).setSession(key.address, now + 7200)).wait();
    await assert.rejects(vault.connect(key).spend.staticCall(gdk, merchant.address, 1n, id('m')), /counterparty not approved/);
    await (await vault.connect(agentOwner).setCounterparty(key.address, merchant.address, true)).wait();
    await assert.rejects(vault.connect(key).spend.staticCall(gdk, merchant.address, 1n, id('m')), /token not whitelisted/);
    // Sub-cent micro-payments: limits are atomic units. 10 GDK/tx, 25 GDK/hour (refills ~0.007 GDK/s).
    await (await vault.connect(agentOwner).setLimit(key.address, gdk, parseEther('10'), parseEther('25'))).wait();
    await (await vault.connect(key).spend(gdk, merchant.address, 1n, id('micro'), { gasLimit: 300000 })).wait();
    assert.equal(await gdk.balanceOf(merchant.address), 1n);
    await assert.rejects(vault.connect(key).spend.staticCall(gdk, merchant.address, parseEther('11'), id('m')), /over per-tx limit/);
    await (await vault.connect(key).spend(gdk, merchant.address, parseEther('10'), id('a'), { gasLimit: 300000 })).wait();
    await (await vault.connect(key).spend(gdk, merchant.address, parseEther('10'), id('b'), { gasLimit: 300000 })).wait();
    await assert.rejects(vault.connect(key).spend.staticCall(gdk, merchant.address, parseEther('10'), id('c')), /over hourly limit/);
    await warp(1800); // half an hour refills half the hourly budget
    await (await vault.connect(key).spend(gdk, merchant.address, parseEther('10'), id('d'), { gasLimit: 300000 })).wait();
    await assert.rejects(vault.connect(key).spend.staticCall(gdk, other.address, 1n, id('e')), /counterparty not approved/);
    await (await vault.connect(agentOwner).setFrozen(true)).wait();
    await assert.rejects(vault.connect(key).spend.staticCall(gdk, merchant.address, 1n, id('f')), /frozen/);
    await (await vault.connect(agentOwner).setFrozen(false)).wait();
    await (await vault.connect(agentOwner).revokeSession(key.address)).wait();
    await assert.rejects(vault.connect(key).spend.staticCall(gdk, merchant.address, 1n, id('g')), /session inactive/);
    await assert.rejects(vault.connect(key).withdraw.staticCall(gdk, key.address, 1n), /owner only/);
});

test('escrowed agent work settles by attestation, acceptance or timeout, and disputes can slash KYA stake', async t => {
    const { treasury, steward, member, agentOwner, agentOperator, gdk, afk, keys, warp, provider } = await setup(t);
    const registry = await deploy('AgentRegistry', steward, await afk.getAddress(), steward.address, 3600);
    const escrow = await deploy('TaskEscrow', steward, await registry.getAddress(), steward.address);
    await (await registry.connect(steward).setReporter(await escrow.getAddress(), true)).wait();
    await (await afk.connect(treasury).transfer(agentOwner.address, parseEther('100'))).wait();
    await (await afk.connect(agentOwner).approve(registry, parseEther('100'))).wait();
    await (await registry.connect(agentOwner).register(agentOperator.address, id('agent-code-v1'), 'ipfs://agent-card', parseEther('100'))).wait();
    assert.equal((await registry.getAgent(1)).stake, parseEther('100'));
    await (await gdk.connect(treasury).transfer(member.address, parseEther('100'))).wait();
    await (await gdk.connect(member).approve(escrow, parseEther('100'))).wait();
    const deadline = (await provider.getBlock('latest')).timestamp + 86400;

    // 1. TEE / zkML attester signature releases instantly.
    const attester = new Wallet(keys[7]);
    await (await escrow.connect(steward).setAttester(attester.address, true)).wait();
    await (await escrow.connect(member).open(1, gdk, parseEther('10'), deadline, 600, id('spec-1'))).wait();
    const digest = keccak256(abi.encode(['uint256', 'address', 'uint256', 'bytes32'], [84532, await escrow.getAddress(), 1, id('result-1')]));
    const attestation = await attester.signMessage(getBytes(digest));
    await assert.rejects(escrow.connect(member).deliver.staticCall(1, id('result-1'), attestation), /operator only/);
    const bad = await new Wallet(keys[6]).signMessage(getBytes(digest));
    await assert.rejects(escrow.connect(agentOperator).deliver.staticCall(1, id('result-1'), bad), /untrusted attestation/);
    await (await escrow.connect(agentOperator).deliver(1, id('result-1'), attestation)).wait();
    assert.equal(await gdk.balanceOf(agentOwner.address), parseEther('10'));

    // 2. Optimistic: no attestation, released after the dispute window.
    await (await escrow.connect(member).open(1, gdk, parseEther('10'), deadline, 600, id('spec-2'))).wait();
    await (await escrow.connect(agentOperator).deliver(2, id('result-2'), '0x')).wait();
    await assert.rejects(escrow.finalize.staticCall(2), /dispute window open/);
    await warp(601);
    await (await escrow.finalize(2)).wait();
    assert.equal(await gdk.balanceOf(agentOwner.address), parseEther('20'));

    // 3. Dispute: arbiter refunds the buyer and slashes stake to them.
    await (await escrow.connect(member).open(1, gdk, parseEther('10'), deadline + 1000, 600, id('spec-3'))).wait();
    await (await escrow.connect(agentOperator).deliver(3, id('bad-data'), '0x')).wait();
    await (await escrow.connect(member).dispute(3)).wait();
    const before = await gdk.balanceOf(member.address);
    await (await escrow.connect(steward).resolve(3, 0, parseEther('25'))).wait();
    assert.equal(await gdk.balanceOf(member.address), before + parseEther('10'));
    assert.equal(await afk.balanceOf(member.address), parseEther('25'));
    const record = await registry.getAgent(1);
    assert.equal(record.completed, 2n);
    assert.equal(record.failed, 1n);
    assert.equal(record.stake, parseEther('75'));

    // 4. Missed deadline: buyer reclaims.
    const shortDeadline = (await provider.getBlock('latest')).timestamp + 100;
    await (await escrow.connect(member).open(1, gdk, parseEther('5'), shortDeadline, 600, id('spec-4'))).wait();
    await warp(200);
    await (await escrow.connect(member).reclaim(4)).wait();
    assert.equal((await registry.getAgent(1)).failed, 2n);
    await assert.rejects(registry.connect(member).report.staticCall(1, true, id('x')), /reporter only/);
});

test('GPU-hour vouchers redeem only inside the delivery window, and royalties split to contributors', async t => {
    const { provider, steward, treasury, member, agentOwner, other, gdk, warp } = await setup(t);
    const vouchers = await deploy('ComputeVoucher', steward, steward.address, 'https://afroledger.org/compute/{id}.json');
    const gpu = agentOwner;
    await assert.rejects(vouchers.connect(gpu).createSku.staticCall(id('H100'), id('us-central'), 0, 1), /provider only/);
    await (await vouchers.connect(steward).setProvider(gpu.address, true)).wait();
    const now = (await provider.getBlock('latest')).timestamp;
    await (await vouchers.connect(gpu).createSku(id('H100-80GB'), id('us-central'), now + 1000, now + 5000)).wait();
    await (await vouchers.connect(gpu).issue(1, 40)).wait();
    await (await vouchers.connect(gpu).safeTransferFrom(gpu.address, member.address, 1, 8, '0x')).wait();
    await assert.rejects(vouchers.connect(member).redeem.staticCall(1, 4, id('job')), /outside delivery window/);
    await warp(1500);
    await (await vouchers.connect(member).redeem(1, 4, id('job'))).wait();
    assert.equal(await vouchers.balanceOf(member.address, 1), 4n);
    await assert.rejects(vouchers.connect(member).confirm.staticCall(1, id('receipt')), /sku provider only/);
    await (await vouchers.connect(gpu).confirm(1, id('receipt'))).wait();

    const splitter = await deploy('ModelRoyaltySplitter', steward, id('weights'), id('license'),
        [agentOwner.address, member.address, other.address], [5000, 3000, 2000]);
    await (await gdk.connect(treasury).transfer(await splitter.getAddress(), 1000n)).wait(); // micro-royalties
    await (await splitter.release(gdk, member.address)).wait();
    assert.equal(await gdk.balanceOf(member.address), 300n);
    await (await gdk.connect(treasury).transfer(await splitter.getAddress(), 1000n)).wait();
    assert.equal(await splitter.pending(gdk, member.address), 300n);
    assert.equal(await splitter.pending(gdk, agentOwner.address), 1000n);
    await assert.rejects(splitter.release.staticCall(gdk, steward.address), /nothing due/);
});
