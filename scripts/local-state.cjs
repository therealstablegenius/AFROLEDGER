const fs=require('node:fs');
const {join,dirname,isAbsolute}=require('node:path');
const {randomUUID}=require('node:crypto');
const {JsonRpcProvider}=require('ethers');

const ROOT=join(__dirname,'..');
const configured=process.env.LEDGER_STATE_DIR;
if(configured && !isAbsolute(configured)) throw new Error('LEDGER_STATE_DIR must be an absolute persistent volume path.');
const STATE=configured||ROOT;
const roster=join(STATE,'data','people.json');
const deployment=join(STATE,'deployments','local.json');
const database=join(STATE,'.ledger-state','ganache');
const CHAIN=84532;

function read(file,fallback) {
    try {return JSON.parse(fs.readFileSync(file,'utf8'));}
    catch(error){if(error.code==='ENOENT'&&fallback!==undefined)return fallback;throw error;}
}

function write(file,value) {
    fs.mkdirSync(dirname(file),{recursive:true,mode:0o700});
    const temp=file+'.'+randomUUID()+'.tmp';
    try{
        fs.writeFileSync(temp,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
        fs.renameSync(temp,file);
    }finally{fs.rmSync(temp,{force:true});}
}

async function locked(file,action) {
    fs.mkdirSync(dirname(file),{recursive:true,mode:0o700});
    const lock=file+'.lock';
    const handle=fs.openSync(lock,'wx',0o600);
    try{return await action();}
    finally{fs.closeSync(handle);fs.unlinkSync(lock);}
}

function localhost(value) {
    const url=new URL(value);
    if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!url.port||
        url.username||url.password||url.pathname!=='/'||url.search||url.hash) {
        throw new Error('Use an explicit loopback URL such as http://127.0.0.1:8545.');
    }
    return url.href;
}

async function connect(url) {
    const provider=new JsonRpcProvider(localhost(url),undefined,{staticNetwork:false});
    try {
        if((await provider.getNetwork()).chainId!==BigInt(CHAIN)) throw new Error('Expected the local virtual Base Sepolia chain (84532).');
        if(!String(await provider.send('web3_clientVersion',[])).toLowerCase().includes('ganache')){
            throw new Error('Expected a local Ganache test node.');
        }
        return provider;
    }catch(error){provider.destroy();throw error;}
}

function cli(main){
    main().catch(error=>{console.error(error.message);process.exitCode=1;});
}

module.exports={ROOT,STATE,roster,deployment,database,CHAIN,read,write,locked,localhost,connect,cli};
