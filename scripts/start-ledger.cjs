const fs=require('node:fs');
const {dirname}=require('node:path');
const ganache=require('ganache');
const {CHAIN,cli,database,deployment,roster,read}=require('./local-state.cjs');

cli(async()=>{
    const port=Number(process.env.LEDGER_PORT||8545);
    if(!Number.isInteger(port)||port<1024||port>65535) throw new Error('Use a local port from 1024 to 65535.');
    const dep=read(deployment,null);
    const people=read(roster,[]);
    if((dep||people.length)&&!fs.existsSync(database)) throw new Error('Existing ledger records but missing chain database. Restore the matching backup; do not redeploy.');
    fs.mkdirSync(dirname(database),{recursive:true,mode:0o700});
    fs.mkdirSync(database,{recursive:true,mode:0o700});
    const server=ganache.server({database:{dbPath:database},chain:{chainId:CHAIN,networkId:CHAIN},wallet:{deterministic:true,totalAccounts:12},logging:{quiet:true}});
    try{
        await server.listen(port,'127.0.0.1');
        if(dep){
            if(dep.chainId!==CHAIN) throw new Error('Manifest chain ID mismatch.');
            for(const key of ['afroLedger','evidenceRegistry','ancestryRegistry','afk','gdk','rewards']){
                const address=dep[key];
                if(!/^0x[0-9a-fA-F]{40}$/.test(address||'')) throw new Error('Invalid manifest address: '+key);
                const code=await server.provider.request({method:'eth_getCode',params:[address,'latest']});
                if(!code||code==='0x') throw new Error('Missing contract at existing '+key+' address. Restore matching state; do not redeploy.');
            }
        }else if(people.length) throw new Error('Roster exists without deployment manifest.');
        console.log('Persistent virtual Base Sepolia ready on http://127.0.0.1:'+port+' (chain '+CHAIN+'). Synthetic test accounts only.');
    }catch(error){await server.close().catch(()=>{});throw error;}
    let closing=false;
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{
        if(closing)return;
        closing=true;
        try{await server.close();process.exitCode=0;}catch(error){console.error(error.message);process.exitCode=1;}
    });
});
