const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { BrowserProvider, Contract, ContractFactory, Wallet, id, parseEther } = require('ethers');
const ganache = require('ganache');
const {compile}=require('../scripts/compile.cjs');
const {prepare,verifyInitialDeployment}=require('../scripts/prepare-deployment.cjs');

const compiled = compile();

async function deploy(name, signer, ...args) {
    const artifact = compiled[name + '.sol'][name];
    return (await new ContractFactory(artifact.abi, artifact.evm.bytecode.object, signer).deploy(...args))
        .waitForDeployment();
}

async function developerSchedule(provider, beneficiary) {
    const start = (await provider.getBlock('latest')).timestamp;
    return {beneficiary, start, cliff:start+100, end:start+200};
}

async function setup(t) {
    const rpc = ganache.provider({ chain:{chainId:84532}, logging: { quiet: true } });
    t.after(() => rpc.disconnect());
    const provider = new BrowserProvider(rpc);
    const admin = await provider.getSigner(0);
    const guardian = await provider.getSigner(1);
    const recipient = await provider.getSigner(2);
    const verifiers = Object.values(rpc.getInitialAccounts()).slice(3, 5)
        .map(account => new Wallet(account.secretKey))
        .sort((a, b) => a.address.toLowerCase().localeCompare(b.address.toLowerCase()));
    return { rpc, provider, admin, guardian, recipient, verifiers };
}

test('fixed cap and cliff preserve the beneficiary and release only the allocation', async t => {
    const { rpc, provider, admin, recipient, guardian } = await setup(t);
    const token = await deploy('AfroKoin', admin, admin.address, id('genesis manifest'), await developerSchedule(provider, guardian.address));
    assert.equal(await token.totalSupply(), parseEther('100000'));
    const now = (await provider.getBlock('latest')).timestamp;
    const allocation = parseEther('250');
    const vault = await deploy('KoinVesting', admin, token, recipient.address, allocation, now, now + 100, now + 200);
    await (await token.transfer(vault, allocation + 1n)).wait();
    await assert.rejects(vault.release.staticCall());
    assert.equal(await vault.vestedAt(now + 100), allocation / 2n);
    await rpc.request({ method: 'evm_increaseTime', params: [210] });
    await rpc.request({ method: 'evm_mine', params: [] });
    await (await vault.connect(guardian).release()).wait();
    assert.equal(await token.balanceOf(recipient.address), allocation);
    assert.equal(await token.balanceOf(vault), 1n);
    await assert.rejects(vault.release.staticCall());
});

test('claims require live evidence, distinct signers and an available rolling budget', async t => {
    const { rpc, provider, admin, guardian, recipient, verifiers } = await setup(t);
    const token = await deploy('GodKoin', admin, admin.address, id('genesis GDK'), await developerSchedule(provider, guardian.address));
    const ledger = await deploy('AfroLedger', admin, admin.address);
    const registry = new Contract(await ledger.evidenceRegistry(), compiled['EvidenceRegistry.sol'].EvidenceRegistry.abi, admin);
    await (await registry.addAttestor(admin.address)).wait();
    const rewards = await deploy('VerifiedGodKoinRewards', admin, token, registry, admin.address, guardian.address, 2, 10, 10);
    await (await token.transfer(rewards, 100)).wait();
    for (const verifier of verifiers) await (await rewards.addVerifier(verifier.address)).wait();

    const domain = { name:'GodKoin Verified Rewards', version:'2', chainId:(await provider.getNetwork()).chainId,
        verifyingContract:await rewards.getAddress() };
    const types = { Reward: [
        {name:'recipient',type:'address'}, {name:'amount',type:'uint256'},
        {name:'decisionId',type:'bytes32'}, {name:'evidenceRoot',type:'bytes32'}, {name:'deadline',type:'uint256'}
    ] };
    const deadline = (await provider.getBlock('latest')).timestamp + 200000;
    async function ticket(name) {
        const root = id(name), decisionId = await registry.commit.staticCall(root);
        await (await registry.commit(root)).wait();
        const value = { recipient:recipient.address, amount:10, decisionId, evidenceRoot:root, deadline };
        const signatures = await Promise.all(verifiers.map(wallet => wallet.signTypedData(domain, types, value)));
        return [10, decisionId, root, deadline, signatures];
    }

    const first = await ticket('first deed');
    const claim = rewards.connect(recipient).claim;
    await assert.rejects(claim.staticCall(...first.slice(0, 4), [first[4][0], first[4][0]]));
    await assert.rejects(rewards.connect(guardian).claim.staticCall(...first));
    await (await claim(...first)).wait();
    assert.equal(await token.balanceOf(recipient.address), 10n);
    await assert.rejects(claim.staticCall(...first));

    const second = await ticket('second deed');
    await assert.rejects(claim.staticCall(...second));
    const revoked = await ticket('revoked deed');
    await (await registry.revoke(revoked[1])).wait();
    await rpc.request({ method: 'evm_increaseTime', params: [86400] });
    await rpc.request({ method: 'evm_mine', params: [] });
    await assert.rejects(claim.staticCall(...revoked));
    await (await rewards.connect(guardian).setPaused(true)).wait();
    await assert.rejects(claim.staticCall(...second));
    await assert.rejects(rewards.connect(guardian).setPaused.staticCall(false));
    await assert.rejects(rewards.connect(guardian).recoverWhilePaused.staticCall(10));
    await (await rewards.setPaused(false)).wait();
    await (await claim(...second)).wait();
    assert.equal(await token.balanceOf(recipient.address), 20n);
});

test('creator payments preserve the exact total and isolate withdrawals', async t => {
    const { provider, admin, recipient, guardian } = await setup(t);
    const token = await deploy('AfroKoin', admin, admin.address, id('creator pilot genesis'), await developerSchedule(provider, guardian.address));
    await assert.rejects(deploy('AfroKoinCreatorSplit', admin, token, id('invalid'),
        [recipient.address, recipient.address], [7000, 3000]));
    const split = await deploy('AfroKoinCreatorSplit', admin, token, id('producer agreement'),
        [recipient.address, guardian.address], [7000, 3000]);
    await (await token.approve(split, 202)).wait();
    const payment = id('opaque order');
    await (await split.pay(payment, 101)).wait();
    await assert.rejects(split.pay.staticCall(payment, 101));
    assert.equal(await split.available(recipient.address), 71n);
    assert.equal(await split.available(guardian.address), 30n);
    await assert.rejects(split.withdraw.staticCall());
    await (await split.connect(recipient).withdraw()).wait();
    await (await split.connect(guardian).withdraw()).wait();
    assert.equal(await token.balanceOf(recipient.address), 71n);
    assert.equal(await token.balanceOf(guardian.address), 30n);
    assert.equal(await token.balanceOf(split), 0n);
});

test('cultural deed packets support private verification without approving awards', () => {
    const {prepareDeed} = require('../scripts/cultural-deeds.cjs');
    const record = {category:'archive-preservation',eventId:'a'.repeat(32),documentDigest:'b'.repeat(64)};
    const packet = prepareDeed(record);
    assert.notEqual(packet.evidenceRoot, prepareDeed(record).evidenceRoot);
    assert.equal(packet.evidenceRoot, prepareDeed({...record,salt:packet.privateRecord.salt}).evidenceRoot);
    assert.throws(() => prepareDeed({...record,category:'unsupported'}));
    assert.throws(() => prepareDeed({...record,eventId:'name@example.com'}));
});

test('release evidence is revision-bound and fails if a review file changes', t => {
    const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
    const { tmpdir } = require('node:os');
    const { GATES, evaluate, sha256 } = require('../scripts/release-gates.cjs');
    const directory = mkdtempSync(join(tmpdir(), 'koin-release-'));
    t.after(() => rmSync(directory, {recursive:true,force:true}));
    const file = 'review.txt', bytes = 'mock approval';
    writeFileSync(join(directory,file), bytes);
    const data = {revision:'fixture',gates:Object.fromEntries(GATES.map(gate => [
        gate,{status:'approved',reviewer:'fixture reviewer',file,sha256:sha256(bytes)}
    ]))};
    assert.ok(evaluate(data,'fixture',directory).every(item => item.state === 'documented'));
    assert.ok(evaluate(data,'different',directory).every(item => item.state === 'stale revision'));
    writeFileSync(join(directory,file),'changed');
    assert.ok(evaluate(data,'fixture',directory).every(item => item.state === 'evidence missing or changed'));
    delete data.gates.independentAudit;
    assert.equal(evaluate(data,'fixture',directory).find(item => item.gate === 'independentAudit').state,'open');
});

test('both prepared deployment transactions match their mined receipts and fixed genesis allocations', async t => {
    const { provider, admin, rpc } = await setup(t);
    const signers=await Promise.all([5,6,7,8].map(index=>provider.getSigner(index)));
    const developer = await developerSchedule(provider, admin.address);
    const make=(symbol, offset)=>{
        const treasury=signers[offset].address, guardian=signers[offset+1].address;
        const supply='100000000000000000000000';
        return Buffer.from(JSON.stringify({symbol,chainId:84532,supply,treasury,guardian,
            allocations:[
                {name:'Local pilot treasury',category:'treasury',wallet:treasury,amount:parseEther('98700').toString()},
                {name:'Developer',category:'founder',wallet:developer.beneficiary,amount:parseEther('1300').toString(),vesting:developer}
            ]}));
    };
    const files=[make('AFK',0),make('GDK',2)];
    const bad=JSON.parse(files[0]);
    bad.allocations[1].amount=parseEther('1000').toString();
    bad.allocations[0].amount=parseEther('99000').toString();
    await assert.rejects(prepare([Buffer.from(JSON.stringify(bad)),files[1]],compiled), /1,300-token/);
    const plan=await prepare(files,compiled);
    const vaults=[];
    const rebuilt=await prepare(files,compiled);
    assert.deepEqual(plan,rebuilt);
    await assert.rejects(prepare(files.slice().reverse(),compiled),/AFK first/);
    const example=readFileSync(join(__dirname,'../genesis.example.json'));
    await assert.rejects(prepare([files[0],example],compiled),/Replace all example/);
    for(const coin of plan.coins){
        const transaction=await admin.sendTransaction(coin.transaction);
        await transaction.wait();
        const verified=await verifyInitialDeployment(provider,coin,transaction.hash,compiled);
        assert.equal(verified.symbol,coin.symbol);
        const vault=new Contract(verified.developerVault,compiled['KoinVesting.sol'].GenesisDeveloperVesting.abi,admin);
        const token=new Contract(verified.address,compiled[coin.contract+'.sol'][coin.contract].abi,admin);
        assert.equal(await token.balanceOf(coin.treasury),parseEther('98700'));
        assert.equal(await token.balanceOf(verified.developerVault),parseEther('1300'));
        await assert.rejects(vault.release.staticCall());
        vaults.push({vault,token});
        assert.match(verified.address,/^0x[0-9a-fA-F]{40}$/);
        await assert.rejects(verifyInitialDeployment(provider,{...coin,transaction:{...coin.transaction,data:'0x01'}},transaction.hash,compiled),/does not match/);
    }
    await rpc.request({method:'evm_increaseTime',params:[210]});
    await rpc.request({method:'evm_mine',params:[]});
    for(const {vault,token} of vaults){
        await (await vault.release()).wait();
        assert.equal(await token.balanceOf(admin.address),parseEther('1300'));
    }
});

test('both program reviews flow through the shared registry, oracle and GDK payout', async t => {
    const {provider,admin,recipient,guardian,verifiers}=await setup(t);
    const {types,programs,submitApproval,prepareApproval}=require('../scripts/program-oracle.cjs');
    const registry=await deploy('EvidenceRegistry',admin,admin.address);
    const oracle=await deploy('ProgramEvidenceOracle',admin,registry);
    await (await registry.addAttestor(oracle)).wait();
    await (await oracle.setOperator(admin.address,true)).wait();
    const token=await deploy('GodKoin',admin,admin.address,id('program genesis'),await developerSchedule(provider,guardian.address));
    const pool=await deploy('VerifiedGodKoinRewards',admin,token,registry,admin.address,guardian.address,2,10,30);
    await (await token.transfer(pool,50)).wait();
    for(const signer of verifiers)await (await pool.addVerifier(signer.address)).wait();
    const chainId=(await provider.getNetwork()).chainId;
    const domain={name:'AfroLedger Private Program Review',version:'1',chainId,verifyingContract:await oracle.getAddress()};
    const claimDomain={name:'GodKoin Verified Rewards',version:'2',chainId,verifyingContract:await pool.getAddress()};
    const claimTypes={Reward:['address recipient','uint256 amount','bytes32 decisionId','bytes32 evidenceRoot','uint256 deadline'].map(s=>{const [type,name]=s.split(' ');return {type,name}})};
    const now=(await provider.getBlock('latest')).timestamp;
    for(const [program,activity] of Object.entries(programs)){
        const issuer=Wallet.createRandom();
        const enrollment=new Map([[issuer.address,{active:true,program,churchId:program==='DivineLedger'?'synthetic-church':null}]]);
        const review={program,activity,caseKey:id('synthetic case '+program),recipient:recipient.address,amount:5,deadline:now+3600,salt:id('synthetic salt '+program)};
        const signature=await issuer.signTypedData(domain,types,review);
        assert.throws(()=>prepareApproval(domain,review,signature,new Map(),now));
        await assert.rejects(oracle.connect(recipient).submit.staticCall(review.caseKey,id('root')));
        const ticket=await submitApproval(oracle,review,signature,enrollment);
        await assert.rejects(oracle.submit.staticCall(review.caseKey,ticket.evidenceRoot));
        const sigs=await Promise.all(verifiers.map(s=>s.signTypedData(claimDomain,claimTypes,ticket)));
        const args=[ticket.amount,ticket.decisionId,ticket.evidenceRoot,ticket.deadline,sigs];
        await (await pool.connect(recipient).claim(...args)).wait();
        await assert.rejects(pool.connect(recipient).claim.staticCall(...args));
    }
    assert.equal(await token.balanceOf(recipient.address),10n);
});
