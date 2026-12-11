const {Contract,formatUnits}=require('ethers');
const {roster,deployment,read,connect,cli}=require('./local-state.cjs');
cli(async()=>{
    const dep=read(deployment,null),people=read(roster,[]);
    const output={network:'virtual-base-sepolia',rosterCount:people.length};
    if(process.argv.includes('--people'))output.roster=people.map(({personId,wallet,category,status})=>({personId,wallet,category,status}));
    if(dep){
        const provider=await connect(dep.rpc);
        try{
            const abi=['function totalSupply() view returns (uint256)','function balanceOf(address) view returns (uint256)'];
            const afk=new Contract(dep.afk,abi,provider);
            const gdk=new Contract(dep.gdk,abi,provider);
            output.contracts={afroLedger:dep.afroLedger,deedRegistry:dep.evidenceRegistry,afk:dep.afk,gdk:dep.gdk,rewards:dep.rewards};
            output.units={afk:formatUnits(await afk.totalSupply()),gdk:formatUnits(await gdk.totalSupply()),
                rewardsReserve:formatUnits(await gdk.balanceOf(dep.rewards))};
        }finally{provider.destroy();}
    }else{output.chain='not deployed locally';}
    console.log(JSON.stringify(output,null,2));
});
