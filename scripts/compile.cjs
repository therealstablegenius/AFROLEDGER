const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const solc = require('solc');

// extraDirs (e.g. test/mocks) are compiled only when a test asks for them; production builds stay src/ only.
function compile(extraDirs = []) {
    const sourcePath = join(__dirname, '../src');
    const sources = Object.fromEntries(readdirSync(sourcePath).filter(name => name.endsWith('.sol')).sort().map(name => [
        name, {content:readFileSync(join(sourcePath,name),'utf8')}
    ]));
    for (const dir of extraDirs) {
        const abs = join(__dirname, '..', dir);
        for (const name of readdirSync(abs).filter(n => n.endsWith('.sol')).sort()) sources[name] = {content:readFileSync(join(abs,name),'utf8')};
    }
    const result = JSON.parse(solc.compile(JSON.stringify({
        language:'Solidity',sources,
        settings:{optimizer:{enabled:true,runs:200},evmVersion:'shanghai',outputSelection:{'*':{'*':['abi','evm.bytecode']}}}
    }), {
        import(name) {
            try { return {contents:readFileSync(require.resolve(name),'utf8')}; }
            catch { return {error:'Missing import '+name}; }
        }
    }));
    assert.deepEqual((result.errors || []).filter(item => item.severity === 'error'),[]);
    return result.contracts;
}

module.exports = {compile};
