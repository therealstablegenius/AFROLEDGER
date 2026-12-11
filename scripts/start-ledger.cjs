const ganache=require('ganache');
const {CHAIN,cli}=require('./local-state.cjs');

cli(async()=>{
    const port=Number(process.env.LEDGER_PORT||8545);
    if(!Number.isInteger(port)||port<1024||port>65535) throw new Error('Use a local port from 1024 to 65535.');
    const server=ganache.server({chain:{chainId:CHAIN,networkId:CHAIN},wallet:{deterministic:true,totalAccounts:12},logging:{quiet:true}});
    await server.listen(port,'127.0.0.1');
    console.log('Virtual Base Sepolia ready on http://127.0.0.1:'+port+' (chain '+CHAIN+'). Test accounts only.');
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close().then(()=>{process.exitCode=0;}));
});
