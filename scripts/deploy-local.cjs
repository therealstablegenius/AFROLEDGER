const {connect,write,locked,deployment,roster,read,cli}=require('./local-state.cjs');
const {deployStack}=require('./local-stack.cjs');

cli(()=>locked(deployment,async()=>{
    if(read(deployment,null)||read(roster,[]).length) throw new Error('Existing manifest or roster. Do not redeploy; use ledger:status or restore the matching chain database.');
    const rpc=process.env.LEDGER_RPC||'http://127.0.0.1:8545';
    const provider=await connect(rpc);
    try{
        const deployer=await provider.getSigner(0);
        if(await provider.getTransactionCount(await deployer.getAddress(),'latest')!==0) throw new Error('Non-pristine deployer account; possible partial deployment. Inspect state before continuing.');
        const {manifest}=await deployStack(provider);
        write(deployment,{...manifest,rpc});
        console.log('Saved synthetic chain addresses to deployments/local.json.');
    }finally{provider.destroy();}
}));
