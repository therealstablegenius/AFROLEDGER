const { readFileSync } = require('node:fs');
const { Contract, ContractFactory, getAddress, keccak256, JsonRpcProvider } = require('ethers');
const { compile } = require('./compile.cjs');
const { validate, DEVELOPER_ALLOCATION } = require('./manifest.cjs');
const { revisionDigest } = require('./release-gates.cjs');

const CHAIN = 84532;
const CONTRACTS = {AFK:'AfroKoin',GDK:'GodKoin'};

function normalizeManifest(bytes, expectedSymbol) {
    const manifest = JSON.parse(bytes);
    validate(manifest);
    if (manifest.symbol !== expectedSymbol) throw new Error('Manifest arguments must be AFK first, then GDK.');
    const wallets = [manifest.treasury, manifest.guardian, ...manifest.allocations.flatMap(item =>
        item.vesting?[item.wallet,item.vesting.beneficiary]:[item.wallet])].map(getAddress);
    if (wallets.some(item=>BigInt(item)<256n)) {
        throw new Error('Replace all example or reserved addresses with reviewed testnet addresses.');
    }
    return {manifest,manifestHash:keccak256(bytes)};
}

async function prepare(manifestBytes, artifacts = compile()) {
    const pair = ['AFK','GDK'].map((symbol,index)=>normalizeManifest(manifestBytes[index],symbol));
    if (new Set(pair.flatMap(({manifest})=>[getAddress(manifest.treasury),getAddress(manifest.guardian)])).size!==4) {
        throw new Error('Use four separate treasury and guardian addresses across the two programs.');
    }
    const coins = await Promise.all(pair.map(async({manifest,manifestHash})=>{
        const name=CONTRACTS[manifest.symbol], artifact=artifacts[name+'.sol'][name];
        const treasury=getAddress(manifest.treasury);
        const factory=new ContractFactory(artifact.abi,artifact.evm.bytecode.object);
        const {vesting} = manifest.allocations.find(item => item.category === 'founder');
        const developer = {...vesting, beneficiary:getAddress(vesting.beneficiary)};
        const {data}=await factory.getDeployTransaction(treasury,manifestHash,developer);
        return {symbol:manifest.symbol,contract:name,treasury,developer,manifestHash,supplyBaseUnits:manifest.supply,
            transaction:{chainId:CHAIN,value:'0',data}};
    }));
    return {chainId:CHAIN,revision:revisionDigest(),coins};
}

async function verifyInitialDeployment(provider,coin,transactionHash,artifacts) {
    const {chainId}=await provider.getNetwork();
    if(chainId!==BigInt(CHAIN)) throw new Error('Wrong network, expected Base Sepolia.');
    const receipt=await provider.getTransactionReceipt(transactionHash);
    if(receipt?.status!==1||!receipt.contractAddress) throw new Error('No successful deployment receipt.');
    const transaction=await provider.getTransaction(transactionHash);
    if(!transaction||transaction.to!==null||transaction.data!==coin.transaction.data||transaction.value!==0n) {
        throw new Error('Deployment transaction does not match the reviewed plan.');
    }
    const artifact=artifacts[coin.contract+'.sol'][coin.contract];
    const token=new Contract(receipt.contractAddress,artifact.abi,provider);
    const supply=BigInt(coin.supplyBaseUnits);
    const [symbol,decimals,cap,total,manifestHash,treasuryBalance,developerAllocation,vaultAddress]=await Promise.all([
        token.symbol(),token.decimals(),token.MAX_SUPPLY(),token.totalSupply(),token.genesisManifestHash(),
        token.balanceOf(coin.treasury,{blockTag:receipt.blockNumber}), token.DEVELOPER_ALLOCATION(), token.developerVault()
    ]);
    if(symbol!==coin.symbol||decimals!==18n||cap!==supply||total!==supply||
       manifestHash!==coin.manifestHash||treasuryBalance!==supply-DEVELOPER_ALLOCATION||developerAllocation!==DEVELOPER_ALLOCATION) {
        throw new Error('Symbol, supply, manifest or initial treasury balance did not match the plan.');
    }
    const vault = new Contract(vaultAddress, artifacts['KoinVesting.sol'].GenesisDeveloperVesting.abi, provider);
    const [vaultToken, beneficiary, allocation, start, cliff, end, balance] = await Promise.all([
        vault.token(), vault.beneficiary(), vault.allocation(), vault.start(), vault.cliff(), vault.end(),
        token.balanceOf(vaultAddress, {blockTag:receipt.blockNumber})
    ]);
    if (vaultToken !== getAddress(receipt.contractAddress) || beneficiary !== coin.developer.beneficiary ||
        allocation !== DEVELOPER_ALLOCATION || balance !== allocation ||
        start !== BigInt(coin.developer.start) || cliff !== BigInt(coin.developer.cliff) ||
        end !== BigInt(coin.developer.end)) {
        throw new Error('Developer vault does not match the reviewed genesis allocation.');
    }
    return {symbol,address:receipt.contractAddress,transactionHash,blockNumber:receipt.blockNumber,developerVault:vaultAddress};
}

async function main() {
    const [afk,gdk,afkHash,gdkHash,...extra]=process.argv.slice(2);
    if(!afk||!gdk||Boolean(afkHash)!==Boolean(gdkHash)||extra.length) {
        throw new Error('Usage: node scripts/prepare-deployment.cjs AFK.json GDK.json [AFK_TX_HASH GDK_TX_HASH]');
    }
    const artifacts=compile();
    const plan=await prepare([readFileSync(afk),readFileSync(gdk)],artifacts);
    if(!afkHash) return console.log(JSON.stringify(plan,null,2));
    if(!process.env.BASE_SEPOLIA_RPC_URL) throw new Error('Set BASE_SEPOLIA_RPC_URL for receipt checks.');
    const provider=new JsonRpcProvider(process.env.BASE_SEPOLIA_RPC_URL);
    try {
        const results=await Promise.all([afkHash,gdkHash].map((hash,index)=>
            verifyInitialDeployment(provider,plan.coins[index],hash,artifacts)));
        console.log(JSON.stringify({chainId:CHAIN,revision:plan.revision,verified:results},null,2));
    } finally {provider.destroy();}
}

if(require.main===module) main().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={prepare,verifyInitialDeployment};
