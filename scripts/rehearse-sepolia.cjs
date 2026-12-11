const assert=require('node:assert/strict');
const ganache=require('ganache');
const {BrowserProvider,Wallet,parseEther,formatUnits}=require('ethers');
const {CHAIN,cli}=require('./local-state.cjs');
const {deployStack}=require('./local-stack.cjs');
const {addPerson,commitReviewedDeed}=require('./roster.cjs');

cli(async()=>{
    const rpc=ganache.provider({chain:{chainId:CHAIN,networkId:CHAIN},wallet:{totalAccounts:12,deterministic:true},logging:{quiet:true}});
    try{
        const provider=new BrowserProvider(rpc);
        const {manifest,registry,rewards,gdk,attestor,recipient,verifiers,gdkGuardian}=await deployStack(provider);
        const people=[];
        const person=addPerson(people,{wallet:recipient.address,category:'archive-preservation'});
        assert.throws(()=>addPerson(people,{wallet:recipient.address}),/already/);
        await commitReviewedDeed(registry.connect(attestor),person);
        const idempotent=await commitReviewedDeed(registry.connect(attestor),person);
        assert.equal(idempotent.decisionId,person.decisionId);
        const domain={name:'GodKoin Verified Rewards',version:'2',chainId:CHAIN,verifyingContract:manifest.rewards};
        const types={Reward:[
            {name:'recipient',type:'address'},{name:'amount',type:'uint256'},
            {name:'decisionId',type:'bytes32'},{name:'evidenceRoot',type:'bytes32'},{name:'deadline',type:'uint256'}
        ]};
        const amount=parseEther('10'), deadline=(await provider.getBlock('latest')).timestamp+3600;
        const value={recipient:recipient.address,amount,decisionId:person.decisionId,evidenceRoot:person.evidenceRoot,deadline};
        const accounts=rpc.getInitialAccounts();
        const sorted=verifiers.map(v=>new Wallet(accounts[v.address.toLowerCase()].secretKey))
            .sort((a,b)=>a.address.toLowerCase().localeCompare(b.address.toLowerCase()));
        const signatures=await Promise.all(sorted.map(v=>v.signTypedData(domain,types,value)));
        const claim=rewards.connect(recipient).claim;
        const args=[amount,person.decisionId,person.evidenceRoot,deadline];
        await assert.rejects(claim.staticCall(...args,signatures.slice().reverse()));
        await (await rewards.connect(gdkGuardian).setPaused(true)).wait();
        await assert.rejects(claim.staticCall(...args,signatures));
        const rewardAdmin=await provider.getSigner(4);
        await (await rewards.connect(rewardAdmin).setPaused(false)).wait();
        await (await claim(...args,signatures)).wait();
        assert.equal(await gdk.balanceOf(recipient.address),amount);
        await assert.rejects(claim.staticCall(...args,signatures));
        console.log(JSON.stringify({network:'virtual-base-sepolia',chainId:CHAIN,sourceRevision:manifest.revision,
            reviewedMintPerCoin:'100000',registeredComponents:3,syntheticRosterRecords:people.length,verifiedPayoutGDK:formatUnits(amount),
            tests:['duplicate roster wallet rejected','evidence commit is idempotent','reversed signatures rejected',
                'guardian pause blocked payout','two distinct verifiers authorized payout','replay rejected'],
            remoteBroadcasts:0},null,2));
    }finally{await rpc.disconnect();}
});
