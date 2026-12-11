const {parseArgs}=require('node:util');
const {roster,read,write,locked,cli}=require('./local-state.cjs');
const {addPerson}=require('./roster.cjs');
cli(()=>locked(roster,async()=>{
    const {values}=parseArgs({options:{wallet:{type:'string'},name:{type:'string'},category:{type:'string'},
        'document-digest':{type:'string'}}});
    if(!values.wallet)throw new Error('Supply --wallet with a local test account.');
    const people=read(roster,[]);
    const person=addPerson(people,{...values,documentDigest:values['document-digest']});
    write(roster,people);
    console.log(JSON.stringify({personId:person.personId,evidenceRoot:person.evidenceRoot,status:person.status,
        syntheticEvidence:person.syntheticEvidence}));
}));
