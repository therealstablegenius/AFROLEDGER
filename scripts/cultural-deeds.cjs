const {createHash, randomBytes} = require('node:crypto');

const policy = Object.freeze({
    'archive-preservation': 'Verify the item was preserved and that the custodian approved its use.',
    'youth-mentoring': 'Obtain confirmation from the responsible program. Keep student identities private.',
    'elder-support': 'Confirm completed service with a responsible program or consented witness.',
    'neighborhood-service': 'Confirm completed work with an independent project organizer.'
});
const POLICY_VERSION = 'godkoin-cultural-deeds-1';

// Call only after an operator has validated the restricted off-chain case record.
function prepareDeed({category, eventId, documentDigest, salt=randomBytes(32).toString('hex')}) {
    if (!Object.hasOwn(policy, category)) throw new Error('Unsupported cultural service category.');
    if (typeof eventId !== 'string' || !/^[a-f0-9]{32}$/.test(eventId) || /^0+$/.test(eventId)) {
        throw new Error('Use a stable opaque event ID assigned by the intake system.');
    }
    if (typeof documentDigest !== 'string' || !/^[a-f0-9]{64}$/.test(documentDigest) || /^0+$/.test(documentDigest)) {
        throw new Error('A nonzero SHA-256 checksum of the reviewed evidence is required.');
    }
    if (typeof salt !== 'string' || !/^[a-f0-9]{64}$/.test(salt) || /^0+$/.test(salt)) {
        throw new Error('A private 32-byte salt is required.');
    }
    const content = JSON.stringify([POLICY_VERSION, category, eventId, documentDigest, salt]);
    const evidenceRoot = '0x' + createHash('sha256').update(content).digest('hex');
    return {evidenceRoot, privateRecord:{policyVersion:POLICY_VERSION, eventId, category, documentDigest, salt},
        verificationGuidance:policy[category]};
}

module.exports = {policy, prepareDeed};
