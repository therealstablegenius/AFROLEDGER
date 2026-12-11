const {connect,write,locked,deployment,cli}=require('./local-state.cjs');
const {deployStack}=require('./local-stack.cjs');

cli(()=>locked(deployment,async()=>{
    const rpc=process.env.LEDGER_RPC||'http://127.0.0.1:8545';
    const provider=await connect(rpc);
    try{
        const {manifest}=await deployStack(provider);
        write(deployment,{...manifest,rpc});
        console.log('Saved synthetic chain addresses to deployments/local.json.');
    }finally{provider.destroy();}
}));
