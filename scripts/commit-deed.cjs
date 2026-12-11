const {parseArgs}=require('node:util');
const {Contract}=require('ethers');
const {roster,deployment,read,write,locked,connect,cli}=require('./local-state.cjs');
const {commitReviewedDeed}=require('./roster.cjs');

cli(()=>locked(roster,async()=>{
    const {values}=parseArgs({options:{person:{type:'string'},reviewed:{type:'boolean'}}});
    if(!values.person||!values.reviewed)throw new Error('Supply --person and --reviewed after reviewing a local test deed.');
    const dep=read(deployment),people=read(roster,[]);
    const person=people.find(value=>value.personId===values.person);
    if(!person)throw new Error('Local test record not found.');
    if(dep.network!=='virtual-base-sepolia')throw new Error('Expected a virtual Base Sepolia deployment.');
    const provider=await connect(dep.rpc);
    try{
        const attestor=await provider.getSigner(dep.attestorIndex);
        if(attestor.address!==dep.attestor)throw new Error('Local attestor does not match the deployment.');
        const registry=new Contract(dep.evidenceRegistry,[
            'event EvidenceCommitted(bytes32 indexed decisionId, bytes32 indexed root, address indexed attestor, uint256 sequence)',
            'function commit(bytes32 root) returns (bytes32)',
            'function valid(bytes32 id, bytes32 root) view returns (bool)'
        ],attestor);
        await commitReviewedDeed(registry,person);
        write(roster,people);
        console.log(JSON.stringify({status:person.status,decisionId:person.decisionId,transaction:person.commitTx}));
    }finally{provider.destroy();}
}));
