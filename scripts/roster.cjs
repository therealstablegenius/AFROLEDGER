const {randomUUID,randomBytes,createHash}=require('node:crypto');
const {getAddress,ZeroAddress}=require('ethers');
const {prepareDeed}=require('./cultural-deeds.cjs');

function addPerson(people,{wallet,name='',category='neighborhood-service',documentDigest}){
    const normalized=getAddress(wallet);
    if(normalized===ZeroAddress) throw new Error('Use a nonzero local test wallet.');
    if(people.some(person=>person.wallet===normalized)) throw new Error('This test wallet is already in the roster.');
    if(typeof name!=='string'||name.length>120) throw new Error('Use a short synthetic display name.');
    const personId=randomUUID(),eventId=randomBytes(16).toString('hex');
    const checksum=documentDigest||createHash('sha256').update('synthetic local evidence '+eventId).digest('hex');
    const {evidenceRoot,privateRecord}=prepareDeed({category,eventId,documentDigest:checksum});
    const person={...privateRecord,personId,displayName:name,wallet:normalized,evidenceRoot,
        syntheticEvidence:!documentDigest,status:'intake'};
    people.push(person);
    return person;
}

async function commitReviewedDeed(registry,person){
    const rebuilt=prepareDeed(person);
    if(rebuilt.evidenceRoot!==person.evidenceRoot) throw new Error('Local evidence root does not match its intake record.');
    if(person.status==='committed'){
        if(!await registry.valid(person.decisionId,person.evidenceRoot)) {
            throw new Error('The recorded approval is unavailable or revoked. Check the local chain before proceeding.');
        }
        return person;
    }
    const approver=await registry.runner.getAddress();
    const matches=await registry.queryFilter(registry.filters.EvidenceCommitted(null,person.evidenceRoot,approver));
    const receipt=matches.length?null:await (await registry.commit(person.evidenceRoot)).wait();
    const event=matches[0]||receipt.logs.map(log=>{
        try{return registry.interface.parseLog(log);}catch{return null;}
    }).find(log=>log?.name==='EvidenceCommitted'&&log.args.root===person.evidenceRoot&&log.args.attestor===approver);
    if(!event||!await registry.valid(event.args.decisionId,person.evidenceRoot)){
        throw new Error('No active matching registry approval.');
    }
    return Object.assign(person,{status:'committed',decisionId:event.args.decisionId,commitTx:receipt?.hash||event.transactionHash});
}

module.exports={addPerson,commitReviewedDeed};
