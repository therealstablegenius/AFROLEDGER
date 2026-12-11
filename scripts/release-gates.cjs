const {createHash} = require('node:crypto');
const {readFileSync, readdirSync} = require('node:fs');
const {join} = require('node:path');

const GATES = [
    'frozenTests',
    'independentAudit',
    'legalReview',
    'allocationAndGovernance',
    'testnetAndFirstCohort'
];
const ROOT = join(__dirname, '..');

function sha256(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

function revisionDigest(root = ROOT) {
    const files = ['package.json', 'package-lock.json'];
    for (const directory of ['src','scripts','test']) {
        for (const item of readdirSync(join(root,directory), {withFileTypes:true})) {
            if (item.isFile()) files.push(directory + '/' + item.name);
        }
    }
    const entries = files.sort().map(path => [path, sha256(readFileSync(join(root,path)))]);
    return sha256(JSON.stringify(entries));
}

function evaluate(data, revision, directory) {
    return GATES.map(gate => {
        const record = data?.gates?.[gate];
        if (data?.revision !== revision) return {gate, state:'stale revision'};
        if (!record || record.status !== 'approved') return {gate, state:'open'};
        if (typeof record.reviewer !== 'string' || !record.reviewer.trim() ||
            !/^[a-f0-9]{64}$/.test(record.sha256 || '') ||
            !/^[a-zA-Z0-9_.-]+$/.test(record.file || '') || ['.','..'].includes(record.file)) {
            return {gate, state:'missing review or evidence reference'};
        }
        try {
            if (sha256(readFileSync(join(directory,record.file))) === record.sha256) {
                return {gate, state:'documented'};
            }
        } catch {}
        return {gate, state:'evidence missing or changed'};
    });
}

if (require.main === module) {
    const revision = revisionDigest();
    if (process.argv[2] === '--digest') {
        console.log(revision);
    } else {
        const path = process.argv[2] || join(ROOT,'release-gates.json');
        const data = JSON.parse(readFileSync(path,'utf8'));
        const gates = evaluate(data,revision,require('node:path').dirname(path));
        const reviewReady = gates.every(item => item.state === 'documented');
        console.log(JSON.stringify({revision,reviewReady,gates},null,2));
        if (!reviewReady) process.exitCode = 1;
    }
}

module.exports = {GATES, evaluate, revisionDigest, sha256};
