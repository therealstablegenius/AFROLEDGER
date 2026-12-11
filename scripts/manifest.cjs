const {readFileSync} = require('node:fs');
const {getAddress, keccak256, ZeroAddress} = require('ethers');

function address(value) {
    const normalized = getAddress(value);
    if (normalized === ZeroAddress) throw new Error('Allocation and governance addresses must be nonzero.');
    return normalized;
}

function units(value) {
    if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) {
        throw new Error('Amounts must be positive integer strings in base units.');
    }
    return BigInt(value);
}

function validate(manifest) {
    if (!['AFK','GDK'].includes(manifest.symbol) || manifest.chainId !== 84532) {
        throw new Error('This development tool validates AFK and GDK Base Sepolia manifests.');
    }
    if (units(manifest.supply) !== 100000n * 10n**18n) {
        throw new Error('Supply must match the selected development contract.');
    }
    if (address(manifest.treasury) === address(manifest.guardian)) {
        throw new Error('Treasury and guardian addresses must differ.');
    }
    if (!Array.isArray(manifest.allocations) || !manifest.allocations.length) {
        throw new Error('List each allocation.');
    }
    const allowed = new Set(['community', 'treasury', 'founder', 'investor', 'rewards']);
    const names = new Set();
    let total = 0n;
    for (const item of manifest.allocations) {
        address(item.wallet);
        if (typeof item.name !== 'string' || !item.name.trim() || names.has(item.name) || !allowed.has(item.category)) {
            throw new Error('Each allocation needs a unique name and a supported category.');
        }
        names.add(item.name);
        total += units(item.amount);
        if (item.category === 'founder' || item.category === 'investor' || item.vesting) {
            const {start, cliff, end, beneficiary} = item.vesting ?? {};
            address(beneficiary);
            if (![start, cliff, end].every(Number.isSafeInteger) || start <= 0 || start >= cliff || cliff > end) {
                throw new Error('Vested allocations must specify an immutable recipient, a cliff and an end.');
            }
        }
    }
    if (total !== units(manifest.supply)) throw new Error('Allocation amounts must sum to the fixed supply.');
}

if (require.main === module) {
    try {
        const bytes = readFileSync(process.argv[2]);
        const manifest = JSON.parse(bytes);
        validate(manifest);
        console.log(JSON.stringify({symbol:manifest.symbol, chainId:manifest.chainId, manifestHash:keccak256(bytes)}));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
module.exports = {validate};
