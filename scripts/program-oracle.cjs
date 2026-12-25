const { TypedDataEncoder, verifyTypedData, getAddress, isHexString, ZeroHash } = require('ethers');

const programs = Object.freeze({
    LifeLedger: 'voluntary-prevention-check-in',
    DivineLedger: 'church-approved-service'
});
const types = { ProgramApproval: [
    {name:'program',type:'string'}, {name:'activity',type:'string'},
    {name:'caseKey',type:'bytes32'}, {name:'recipient',type:'address'},
    {name:'amount',type:'uint256'}, {name:'deadline',type:'uint256'},
    {name:'salt',type:'bytes32'}
] };

// The caller supplies trusted enrollment records, independently of the submitted review.
// Each Divine Ledger signer is enrolled by the sponsoring church through private governance.
// Keep the typed review, signer and raw activity private. Persist the random caseKey across retries.
function prepareApproval(domain, review, signature, enrollment, now) {
    if (domain.name !== 'AfroLedger Private Program Review' || domain.version !== '1' ||
        !domain.chainId || !domain.verifyingContract) throw Error('Invalid oracle domain');
    if (!Object.hasOwn(programs,review.program) || review.activity !== programs[review.program]) throw Error('Unknown activity');
    for (const field of ['salt','caseKey']) if (!isHexString(review[field],32) || review[field]===ZeroHash) throw Error('Missing private nonce');
    if (BigInt(review.deadline) <= BigInt(now) || BigInt(review.amount)<=0n) throw Error('Expired or empty review');
    const issuer = verifyTypedData(domain,types,review,signature);
    const record=enrollment.get(issuer);
    if (!record?.active || record.program!==review.program ||
        (review.program==='DivineLedger' && !record.churchId) ||
        getAddress(review.recipient)===issuer) throw Error('Reviewer enrollment invalid');
    const root=TypedDataEncoder.hash(domain,types,review);
    return {caseKey:review.caseKey,root,recipient:getAddress(review.recipient),amount:BigInt(review.amount),deadline:BigInt(review.deadline)};
}

async function submitApproval(oracle, review, signature, enrollment) {
    const provider=oracle.runner.provider;
    const domain={name:'AfroLedger Private Program Review',version:'1',chainId:(await provider.getNetwork()).chainId,verifyingContract:await oracle.getAddress()};
    const approval=prepareApproval(domain,review,signature,enrollment,(await provider.getBlock('latest')).timestamp);
    const receipt=await (await oracle.submit(approval.caseKey,approval.root)).wait();
    const registryAddress=await oracle.registry();
    const registry=new (require('ethers').Interface)(['event EvidenceCommitted(bytes32 indexed decisionId,bytes32 indexed root,address indexed attestor,uint256 sequence)']);
    for(const log of receipt.logs){
        if(getAddress(log.address)!==getAddress(registryAddress))continue;
        const event=registry.parseLog(log);
        if(event?.name==='EvidenceCommitted' && event.args.root===approval.root && event.args.attestor===domain.verifyingContract)
            return {recipient:approval.recipient,amount:approval.amount,deadline:approval.deadline,decisionId:event.args.decisionId,evidenceRoot:approval.root};
    }
    throw Error('Missing registry receipt');
}
module.exports={programs,types,prepareApproval,submitApproval};
