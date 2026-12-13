const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const ganache=require('ganache');
test('persistent Ganache reopens the same block and transaction state',async()=>{
    const dir=await fs.mkdtemp(path.join(os.tmpdir(),'afroledger-persistence-'));
    let server;
    const open=async()=>{
        server=ganache.server({database:{dbPath:dir},chain:{chainId:84532,networkId:84532},wallet:{deterministic:true,totalAccounts:12},logging:{quiet:true}});
        await server.listen(0,'127.0.0.1');
        return (method,params=[])=>server.provider.request({method,params});
    };
    try{
        let rpc=await open();
        const [from,to]=await rpc('eth_accounts');
        const tx=await rpc('eth_sendTransaction',[{from,to,value:'0x1',gas:'0x5208'}]);
        const receipt=await rpc('eth_getTransactionReceipt',[tx]);
        assert.equal(receipt.status,'0x1');
        const balance=await rpc('eth_getBalance',[to,'latest']);
        const block=await rpc('eth_getBlockByNumber',['latest',false]);
        await server.close(); server=null;
        rpc=await open();
        assert.equal((await rpc('eth_getBlockByNumber',['latest',false])).hash,block.hash);
        assert.equal((await rpc('eth_getTransactionReceipt',[tx])).blockHash,receipt.blockHash);
        assert.equal(await rpc('eth_getBalance',[to,'latest']),balance);
    }finally{
        try{if(server)await server.close();}finally{await fs.rm(dir,{recursive:true,force:true});}
    }
});
