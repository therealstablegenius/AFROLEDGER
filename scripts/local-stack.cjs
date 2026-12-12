const {Contract,ContractFactory,id,parseEther}=require('ethers');
const {compile}=require('./compile.cjs');
const {prepare,verifyInitialDeployment}=require('./prepare-deployment.cjs');
const {CHAIN}=require('./local-state.cjs');

async function deployStack(provider){
    if((await provider.getNetwork()).chainId!==BigInt(CHAIN))throw new Error('Wrong virtual chain.');
    const actors=await Promise.all(Array.from({length:10},(_,i)=>provider.getSigner(i)));
    const [deployer,governor,afkTreasury,afkGuardian,gdkTreasury,gdkGuardian,recipient,verifier1,verifier2,attestor]=actors;
    const artifacts=compile();
    async function deploy(name,...args){
        const contract=artifacts[name+'.sol'][name];
        return (await new ContractFactory(contract.abi,contract.evm.bytecode.object,deployer).deploy(...args)).waitForDeployment();
    }
    const supply=parseEther('100000').toString();
    const start=(await provider.getBlock('latest')).timestamp;
    const beneficiary=deployer.address;
    const manifests=await Promise.all([['AFK',afkTreasury,afkGuardian],['GDK',gdkTreasury,gdkGuardian]].map(async([symbol,t,g])=>{
        const treasury=await t.getAddress(), guardian=await g.getAddress();
        return Buffer.from(JSON.stringify({symbol,chainId:CHAIN,supply,treasury,guardian,
            allocations:[
                {name:'Synthetic local treasury',category:'treasury',wallet:treasury,amount:parseEther('98700').toString()},
                {name:'Synthetic developer allocation',category:'founder',wallet:beneficiary,amount:parseEther('1300').toString(),
                    vesting:{beneficiary,start,cliff:start+100,end:start+200}}
            ]}));
    }));
    const plan=await prepare(manifests,artifacts);
    const [afk,gdk]=await (async()=>{
        const tokens=[];
        for(const coin of plan.coins){
            const tx=await deployer.sendTransaction(coin.transaction);
            await tx.wait();
            const {address}=await verifyInitialDeployment(provider,coin,tx.hash,artifacts);
            tokens.push(new Contract(address,artifacts[coin.contract+'.sol'][coin.contract].abi,deployer));
        }
        return tokens;
    })();
    const ledger=await deploy('AfroLedger',governor.address);
    const registry=await deploy('EvidenceRegistry',governor.address);
    await (await registry.connect(governor).addAttestor(attestor.address)).wait();
    const rewards=await deploy('VerifiedGodKoinRewards',gdk,registry,gdkTreasury.address,gdkGuardian.address,2,
        parseEther('10'),parseEther('10'));
    for(const v of [verifier1,verifier2])await (await rewards.connect(gdkTreasury).addVerifier(v.address)).wait();
    await (await gdk.connect(gdkTreasury).transfer(rewards,parseEther('1000'))).wait();
    const programRegistry=await deploy('EvidenceRegistry',governor.address);
    const programOracle=await deploy('ProgramEvidenceOracle',programRegistry);
    await (await programRegistry.connect(governor).addAttestor(programOracle)).wait();
    await (await programOracle.connect(governor).setOperator(attestor.address,true)).wait();
    const programRewards=await deploy('VerifiedGodKoinRewards',gdk,programRegistry,gdkTreasury.address,gdkGuardian.address,2,parseEther('10'),parseEther('10'));
    for(const v of [verifier1,verifier2])await (await programRewards.connect(gdkTreasury).addVerifier(v.address)).wait();
    await (await gdk.connect(gdkTreasury).transfer(programRewards,parseEther('100'))).wait();
    const components=[
        ['LifeLedger',programOracle,id('private voluntary prevention review v1')],
        ['DivineLedger',programOracle,id('church verified service v1')],
        ['ProgramGodKoinRewards',programRewards,id('shared program reward pool v1')],
        ['AfroKoin',afk,plan.coins[0].manifestHash],
        ['GodKoin',gdk,plan.coins[1].manifestHash],
        ['VerifiedGodKoinRewards',rewards,id('virtual Sepolia reward parameters')]
    ];
    for(const [name,contract,manifest] of components){
        await (await ledger.connect(governor).registerComponent(id(name),1,contract,manifest)).wait();
        const [registered,hash]=await ledger.components(id(name),1);
        if(registered!==await contract.getAddress()||hash!==manifest)throw new Error('Component registration mismatch.');
    }
    const manifest={
        network:'virtual-base-sepolia',chainId:CHAIN,revision:plan.revision,
        afroLedger:await ledger.getAddress(),evidenceRegistry:await registry.getAddress(),
        ancestryRegistry:await ledger.evidenceRegistry(),afk:await afk.getAddress(),gdk:await gdk.getAddress(),
        programOracle:await programOracle.getAddress(),programRegistry:await programRegistry.getAddress(),programRewards:await programRewards.getAddress(),rewards:await rewards.getAddress(),attestor:attestor.address,attestorIndex:9,
        afkTreasury:afkTreasury.address,gdkTreasury:gdkTreasury.address,
        afkGuardian:afkGuardian.address,gdkGuardian:gdkGuardian.address,
        testRecipient:recipient.address,verifiers:[verifier1.address,verifier2.address]
    };
    return {manifest,artifacts,ledger,registry,afk,gdk,rewards,attestor,recipient,verifiers:[verifier1,verifier2],gdkGuardian};
}

module.exports={deployStack};
