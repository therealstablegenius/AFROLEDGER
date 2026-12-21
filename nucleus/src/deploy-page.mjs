// Genesis deploy page, served at /deploy. Deploys AfroKoin (AFK) and GodKoin (GDK) from the visitor's own
// wallet (MetaMask or any EIP-1193 wallet). The Worker never sees a key and sends nothing: every transaction is
// built in the browser and approved in the wallet. Same contracts, genesis-file format and checks as
// genesis/deploy.cjs and scripts/prepare-deployment.cjs.
import { BYTECODE, SELECTORS, COMPILER, KECCAK_JS } from './genesis-artifacts.mjs';

export const deployKeccakJs = KECCAK_JS;

export const deployHtml = () => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Genesis deploy | The Nucleus</title>
<style>
:root{color-scheme:dark;--bg:#0f1c17;--panel:#17271f;--panel2:#1d3128;--gold:#e7c878;--gold2:#f3dc9f;--muted:#b9cbc0;--line:#33483d;--white:#f7f4e9;--ok:#8fe0b6;--bad:#f0a58f}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--white);font:15px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}
header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 20px;border-bottom:1px solid var(--line);flex-wrap:wrap}
.brand{font-weight:800;letter-spacing:2px}.brand small{display:block;color:var(--muted);font-size:10px;letter-spacing:3px}
main{max-width:860px;margin:0 auto;padding:18px clamp(12px,3vw,28px) 60px}h1{font-size:24px;margin:6px 0 4px}h2{font-size:17px;margin:0 0 10px;color:var(--gold2)}
p,.muted{color:var(--muted)}.step{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin:14px 0}
.step.off{opacity:.45;pointer-events:none}.num{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--gold);color:#13201a;font-weight:800;font-size:13px;margin-right:8px}
button{background:var(--gold);color:#13201a;border:0;border-radius:8px;padding:9px 14px;cursor:pointer;font:inherit;font-size:14px;font-weight:700}
button.secondary{background:transparent;color:var(--white);border:1px solid var(--line)}button:disabled{opacity:.4;cursor:not-allowed}
button:focus-visible,input:focus-visible{outline:3px solid var(--gold2);outline-offset:2px}
input{width:100%;padding:9px;border-radius:7px;border:1px solid var(--line);background:var(--panel2);color:var(--white);font:13.5px ui-monospace,SFMono-Regular,Menlo,monospace}
input.bad{border-color:var(--bad)}label{display:block;color:var(--muted);font-size:13px;margin:10px 0 3px}label b{color:var(--white);font-weight:600}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:4px 18px}@media(max-width:700px){.grid{grid-template-columns:1fr}}
.nets{display:flex;gap:10px;flex-wrap:wrap}.net{flex:1 1 220px;border:1px solid var(--line);border-radius:12px;padding:12px;cursor:pointer;background:var(--panel2)}
.net[aria-pressed=true]{border-color:var(--gold);box-shadow:0 0 0 1px var(--gold) inset}.net b{display:block}.net span{color:var(--muted);font-size:13px}
.bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px}.msg{margin-top:10px;font-size:14px}.msg.err{color:var(--bad)}.msg.ok{color:var(--ok)}
.warn{border:1px solid #8f5a3f;background:#2a1d17;border-radius:10px;padding:10px 12px;color:#f6d2c4;font-size:14px;margin-top:10px}
table{width:100%;border-collapse:collapse;font-size:13.5px;margin-top:8px}td,th{text-align:left;padding:7px 6px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--gold);font-size:11.5px;letter-spacing:1px;text-transform:uppercase}code{font-size:12.5px;overflow-wrap:anywhere;color:var(--gold2)}
.coin{border:1px solid var(--line);border-radius:12px;padding:12px;margin-top:10px;background:var(--panel2)}.coin h3{margin:0 0 4px;font-size:16px}
.pill{display:inline-block;font-size:11px;font-weight:800;letter-spacing:.6px;border:1px solid #7e6d40;color:var(--gold);border-radius:30px;padding:1px 8px;margin-left:6px}
.pill.ok{border-color:#3f8f6a;color:var(--ok)}.pill.bad{border-color:#8f5a3f;color:var(--bad)}
ul.checks{margin:6px 0 0;padding-left:18px;font-size:13.5px;color:var(--muted)}ul.checks li.ok::marker{color:var(--ok)}ul.checks li.bad{color:var(--bad)}
a{color:var(--gold2)}[hidden]{display:none!important}
</style></head><body>
<header><div class="brand">THE NUCLEUS<small>GENESIS DEPLOY</small></div><div class="muted" id="acct">Wallet not connected</div></header>
<main>
<h1>Deploy AfroKoin and GodKoin</h1>
<p>Each coin is created from your own wallet. You approve every step in MetaMask; this page never sees your keys and The Nucleus sends nothing for you. Fixed supply: 100,000 of each coin, 98,700 to the treasury and 1,300 locked for the developer (cliff Jan 1, 2028, fully unlocked Jan 1, 2030).</p>

<section class="step" id="s1"><h2><span class="num">1</span>Connect your wallet</h2>
<p>Open this page in the browser where MetaMask is installed, then pick the account that will pay the fees (your deployer).</p>
<div class="bar"><button id="connect">Connect MetaMask</button><span class="muted" id="bal"></span></div><div class="msg" id="m1"></div></section>

<section class="step off" id="s2"><h2><span class="num">2</span>Choose the network</h2>
<div class="nets">
<div class="net" role="button" tabindex="0" data-net="sepolia" aria-pressed="true"><b>Base Sepolia (test coins)</b><span>Free test ETH. Use this first for the genesis group.</span></div>
<div class="net" role="button" tabindex="0" data-net="mainnet" aria-pressed="false"><b>Base mainnet (live coins)</b><span>Real coins. Costs a little real ETH on Base. Final.</span></div>
</div><div class="warn" id="mainwarn" hidden>Live coins are permanent and public. Use your own wallets only, never test wallets. Your repo still lists an independent audit and a legal review as open steps before mainnet.</div>
<div class="msg" id="m2"></div></section>

<section class="step off" id="s3"><h2><span class="num">3</span>Paste your wallet addresses</h2>
<p>Every address starts with 0x and is 42 characters. The four treasury and guardian wallets must all be different, and the developer wallet must not be any of them.</p>
<div class="grid">
<div><label for="afk_treasury"><b>AfroKoin treasury</b>, gets 98,700 AFK and marketplace payments</label><input id="afk_treasury" autocomplete="off" spellcheck="false" placeholder="0x..."></div>
<div><label for="gdk_treasury"><b>GodKoin treasury</b>, gets 98,700 GDK</label><input id="gdk_treasury" autocomplete="off" spellcheck="false" placeholder="0x..."></div>
<div><label for="afk_guardian"><b>AfroKoin guardian</b></label><input id="afk_guardian" autocomplete="off" spellcheck="false" placeholder="0x..."></div>
<div><label for="gdk_guardian"><b>GodKoin guardian</b></label><input id="gdk_guardian" autocomplete="off" spellcheck="false" placeholder="0x..."></div>
<div><label for="afk_community"><b>AfroKoin community commerce</b>, 70,000 AFK from the treasury</label><input id="afk_community" autocomplete="off" spellcheck="false" placeholder="0x..."></div>
<div><label for="gdk_rewards"><b>GodKoin good-deed rewards</b>, 70,000 GDK from the treasury</label><input id="gdk_rewards" autocomplete="off" spellcheck="false" placeholder="0x..."></div>
<div><label for="developer"><b>Developer (Howard Rice)</b>, 1,300 of each coin, locked</label><input id="developer" autocomplete="off" spellcheck="false" placeholder="0x..."></div>
</div>
<div class="bar"><button id="check">Check addresses</button></div><div class="msg" id="m3"></div></section>

<section class="step off" id="s4"><h2><span class="num">4</span>Approve each coin in MetaMask</h2>
<p>Press Deploy AfroKoin and approve in MetaMask. When AfroKoin passes its checks, Deploy GodKoin turns on. If you close the page, finished coins are remembered in this browser.</p>
<div id="golive" hidden><label for="goword">Type <b>GO LIVE</b> to unlock mainnet deploys</label><input id="goword" autocomplete="off" spellcheck="false"></div>
<div class="coin" id="c-AFK"><h3>AfroKoin (AFK)<span class="pill" id="p-AFK">waiting</span></h3><div class="muted" id="h-AFK"></div><ul class="checks" id="k-AFK"></ul><div class="bar"><button id="d-AFK">Deploy AfroKoin</button></div></div>
<div class="coin" id="c-GDK"><h3>GodKoin (GDK)<span class="pill" id="p-GDK">waiting</span></h3><div class="muted" id="h-GDK"></div><ul class="checks" id="k-GDK"></ul><div class="bar"><button id="d-GDK" disabled>Deploy GodKoin</button></div></div>
<div class="msg" id="m4"></div></section>

<section class="step off" id="s5"><h2><span class="num">5</span>Save your genesis record</h2>
<p>Download all three files and keep them. The genesis files are what each coin's genesis hash proves; the record lists both coin addresses.</p>
<table id="sum"></table>
<div class="bar"><button id="dl-afk" class="secondary">AFK genesis file</button><button id="dl-gdk" class="secondary">GDK genesis file</button><button id="dl-rec">Deployment record</button><button id="copy" class="secondary">Copy addresses</button></div>
<p class="muted">Next: send the AfroKoin address, the GodKoin address and the AfroKoin treasury to your assistant to switch The Nucleus over, or run the command below from the AFROLEDGER folder. Then verify each contract's source on the explorer (compiler ${COMPILER.solc.split('+')[0]}, optimizer on, 200 runs, EVM shanghai).</p>
<p><code id="cmd"></code></p></section>
</main>
<script src="/deploy-keccak.js"></script><script src="/deploy.js"></script></body></html>`;

export const deployJs = `(() => {
'use strict';
const BYTECODE = ${JSON.stringify(BYTECODE)}, SEL = ${JSON.stringify(SELECTORS)};
const NETS = {
  sepolia: { id: 84532, hex: '0x14a34', name: 'Base Sepolia', rpc: 'https://sepolia.base.org', explorer: 'https://sepolia.basescan.org' },
  mainnet: { id: 8453, hex: '0x2105', name: 'Base', rpc: 'https://mainnet.base.org', explorer: 'https://basescan.org' },
};
// Test wallets from the genesis package. Refused on mainnet because their keys were created on a shared computer.
const TEST_WALLETS = ['0xdCb91f205fcC8345ABf8d7Ae72aB57ccc1C1A74B','0x83abde36F9d8C06569B72d6bB58186D289EbDe2F','0x744D3d9d75557B38474718e646bF87b23f77479E','0xA90feEB6fe2fe23B876E7F15018e6410D4815B54','0xcdDd1a92248c98E5714400B3380EeB0b5ae5DDC6','0xA3436E1c3898340D4F5B699Cc79489DFf58F66C2','0x5AC3C91f5071f56c98Dca617eC14c2b6877952c3','0xA25C61ca176D3B1b32aF678e0aCB51B7B3FbCf3C'].map(a => a.toLowerCase());
const VEST = { start: 1798761600, cliff: 1830297600, end: 1893456000 };
const SUPPLY = 100000n * 10n ** 18n, TREAS = 98700n * 10n ** 18n, DEV = 1300n * 10n ** 18n;
const FIELDS = ['afk_treasury','afk_guardian','afk_community','gdk_treasury','gdk_guardian','gdk_rewards','developer'];
const $ = id => document.getElementById(id);
const eth = window.ethereum;
let account = null, net = 'sepolia', addrs = null, manifests = null;

const hex = u8 => '0x' + Array.from(u8, b => b.toString(16).padStart(2, '0')).join('');
const keccak = bytes => hex(window.NobleKeccak.keccak_256(bytes));
const utf8 = s => new TextEncoder().encode(s);
function checksum(a) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(a)) return null;
  const lower = a.slice(2).toLowerCase(), h = keccak(utf8(lower)).slice(2);
  return '0x' + [...lower].map((c, i) => parseInt(h[i], 16) >= 8 ? c.toUpperCase() : c).join('');
}
const word = v => BigInt(v).toString(16).padStart(64, '0');
const say = (id, text, kind) => { const m = $(id); m.textContent = text; m.className = 'msg' + (kind ? ' ' + kind : ''); };
const enable = id => $(id).classList.remove('off');
const disable = id => $(id).classList.add('off');
const errText = e => (e && (e.data && e.data.message || e.message)) || String(e);
const short = a => a.slice(0, 6) + '…' + a.slice(-4);

function manifest(sym) {
  const a = addrs, isA = sym === 'AFK';
  const vest = { beneficiary: a.developer, start: VEST.start, cliff: VEST.cliff, end: VEST.end };
  const m = { symbol: sym, chainId: NETS[net].id, supply: '100000000000000000000000', treasury: isA ? a.afk_treasury : a.gdk_treasury, guardian: isA ? a.afk_guardian : a.gdk_guardian, allocations: [
    isA ? { name: 'AfroKoin community commerce', category: 'community', wallet: a.afk_community, amount: '70000000000000000000000' }
        : { name: 'GodKoin good-deed rewards', category: 'rewards', wallet: a.gdk_rewards, amount: '70000000000000000000000' },
    { name: (isA ? 'AfroKoin' : 'GodKoin') + ' operating treasury', category: 'treasury', wallet: isA ? a.afk_treasury : a.gdk_treasury, amount: '28700000000000000000000' },
    { name: 'Howard Rice developer allocation', category: 'founder', wallet: a.developer, amount: '1300000000000000000000', vesting: vest },
  ] };
  const text = JSON.stringify(m, null, 2) + '\\n';
  return { sym, text, hash: keccak(utf8(text)), treasury: m.treasury };
}
const storeKey = () => 'nucleus-genesis:' + net + ':' + manifests.AFK.hash + ':' + manifests.GDK.hash;
const load = () => { try { return JSON.parse(localStorage.getItem(storeKey())) || {}; } catch { return {}; } };
const save = rec => localStorage.setItem(storeKey(), JSON.stringify(rec));

async function call(to, data) { return eth.request({ method: 'eth_call', params: [{ to, data }, 'latest'] }); }
async function chainOk() {
  const cur = await eth.request({ method: 'eth_chainId' });
  if (parseInt(cur, 16) === NETS[net].id) return true;
  try { await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: NETS[net].hex }] }); }
  catch (e) {
    if (e && e.code === 4902) await eth.request({ method: 'wallet_addEthereumChain', params: [{ chainId: NETS[net].hex, chainName: NETS[net].name, rpcUrls: [NETS[net].rpc], blockExplorerUrls: [NETS[net].explorer], nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 } }] });
    else throw e;
  }
  return parseInt(await eth.request({ method: 'eth_chainId' }), 16) === NETS[net].id;
}
async function showBalance() {
  if (!account) return;
  try { const b = BigInt(await eth.request({ method: 'eth_getBalance', params: [account, 'latest'] })); $('bal').textContent = 'Balance ' + (Number(b) / 1e18).toFixed(5) + ' ETH on ' + NETS[net].name; } catch {}
}

$('connect').onclick = async () => {
  if (!eth) return say('m1', 'No wallet found. Install MetaMask (metamask.io), then reload this page in that browser.', 'err');
  try {
    const accts = await eth.request({ method: 'eth_requestAccounts' });
    account = checksum(accts[0]); $('acct').textContent = 'Connected ' + short(account);
    say('m1', 'Connected. This account pays the deploy fees.', 'ok'); enable('s2'); enable('s3'); await showBalance();
  } catch (e) { say('m1', 'Connection was not approved: ' + errText(e), 'err'); }
};
if (eth && eth.on) { eth.on('accountsChanged', a => { account = a[0] ? checksum(a[0]) : null; $('acct').textContent = account ? 'Connected ' + short(account) : 'Wallet not connected'; showBalance(); }); eth.on('chainChanged', () => showBalance()); }

document.querySelectorAll('.net').forEach(el => {
  const pick = async () => {
    net = el.dataset.net;
    document.querySelectorAll('.net').forEach(n => n.setAttribute('aria-pressed', String(n === el)));
    $('mainwarn').hidden = net !== 'mainnet'; $('golive').hidden = net !== 'mainnet';
    addrs = manifests = null; disable('s4'); disable('s5'); say('m3', '');
    try { if (account && !(await chainOk())) say('m2', 'Switch MetaMask to ' + NETS[net].name + ' to continue.', 'err'); else say('m2', 'Network: ' + NETS[net].name + '.', 'ok'); }
    catch (e) { say('m2', 'Network switch was not approved: ' + errText(e), 'err'); }
    showBalance();
  };
  el.onclick = pick; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
});

$('check').onclick = () => {
  const out = {}; let bad = [];
  for (const f of FIELDS) { const el = $(f), v = checksum(el.value.trim()); el.classList.toggle('bad', !v || BigInt(v) < 256n); if (!v || BigInt(v) < 256n) bad.push(el.previousElementSibling.querySelector('b').textContent); else out[f] = v; }
  if (bad.length) return say('m3', 'Fix these addresses: ' + bad.join(', ') + '.', 'err');
  const gov = [out.afk_treasury, out.afk_guardian, out.gdk_treasury, out.gdk_guardian].map(a => a.toLowerCase());
  if (new Set(gov).size !== 4) return say('m3', 'The two treasuries and two guardians must be four different wallets.', 'err');
  if (gov.includes(out.developer.toLowerCase())) return say('m3', 'The developer wallet must be different from the treasuries and guardians.', 'err');
  if (net === 'mainnet') { const t = FIELDS.filter(f => TEST_WALLETS.includes(out[f].toLowerCase())); if (t.length || (account && TEST_WALLETS.includes(account.toLowerCase()))) return say('m3', 'A test wallet from the genesis package is in use. Use your own wallets for live coins.', 'err'); }
  FIELDS.forEach(f => $(f).value = out[f]);
  addrs = out; manifests = { AFK: manifest('AFK'), GDK: manifest('GDK') };
  say('m3', 'Addresses look good. AFK genesis hash ' + short(manifests.AFK.hash) + ', GDK ' + short(manifests.GDK.hash) + '.', 'ok');
  enable('s4'); render();
};

function render() {
  const rec = load();
  for (const s of ['AFK', 'GDK']) {
    const r = rec[s], p = $('p-' + s);
    p.textContent = r ? (r.verified ? 'deployed, checks passed' : r.address ? 'checks failed' : 'sent, waiting') : 'waiting';
    p.className = 'pill' + (r && r.verified ? ' ok' : r && r.address && !r.verified ? ' bad' : '');
    $('h-' + s).textContent = r && r.address ? 'Address ' + r.address : r && r.tx ? 'Transaction ' + r.tx : 'Treasury ' + manifests[s].treasury;
    $('k-' + s).replaceChildren(...(r && r.checks || []).map(([t, ok]) => { const li = document.createElement('li'); li.textContent = t; li.className = ok ? 'ok' : 'bad'; return li; }));
  }
  $('d-AFK').disabled = !!(rec.AFK && rec.AFK.verified);
  $('d-GDK').disabled = !(rec.AFK && rec.AFK.verified) || !!(rec.GDK && rec.GDK.verified);
  if (rec.AFK && rec.AFK.verified && rec.GDK && rec.GDK.verified) finish(rec);
}

async function receipt(tx) {
  for (let i = 0; i < 180; i++) {
    const r = await eth.request({ method: 'eth_getTransactionReceipt', params: [tx] });
    if (r && r.blockNumber) return r;
    await new Promise(res => setTimeout(res, 2000));
  }
  throw new Error('Still not mined after 6 minutes. Leave this page open and press Deploy again to resume.');
}
async function verify(sym, address) {
  const m = manifests[sym], t = m.treasury.slice(2).toLowerCase().padStart(64, '0');
  const big = async d => BigInt(await call(address, d));
  const symHex = await call(address, SEL.symbol);
  const symbol = new TextDecoder().decode(Uint8Array.from(symHex.slice(130).match(/../g).map(h => parseInt(h, 16)))).replace(/\\0+$/, '').slice(0, Number(BigInt('0x' + symHex.slice(66, 130))));
  const supply = await big(SEL.totalSupply), tb = await big(SEL.balanceOf + t);
  const vault = '0x' + (await call(address, SEL.developerVault)).slice(-40);
  const vb = await big(SEL.balanceOf + vault.slice(2).padStart(64, '0'));
  const mh = (await call(address, SEL.genesisManifestHash)).toLowerCase();
  const checks = [
    ['Symbol is ' + sym, symbol === sym], ['Total supply 100,000', supply === SUPPLY], ['Treasury holds 98,700', tb === TREAS],
    ['Developer vault ' + short(vault) + ' holds 1,300 (locked)', vb === DEV], ['Genesis hash matches the genesis file', mh === m.hash.toLowerCase()],
  ];
  return { checks, vault: checksum(vault), verified: checks.every(c => c[1]) };
}
async function deploy(sym) {
  say('m4', '');
  if (net === 'mainnet' && $('goword').value.trim() !== 'GO LIVE') return say('m4', 'Type GO LIVE above to deploy live coins.', 'err');
  const btn = $('d-' + sym); btn.disabled = true;
  try {
    if (!(await chainOk())) throw new Error('MetaMask is not on ' + NETS[net].name + '.');
    const rec = load(); let r = rec[sym] || {};
    if (!r.tx) {
      const a = addrs, m = manifests[sym];
      const data = BYTECODE[sym] + word(m.treasury) + m.hash.slice(2) + word(a.developer) + word(VEST.start) + word(VEST.cliff) + word(VEST.end);
      say('m4', 'Approve ' + (sym === 'AFK' ? 'AfroKoin' : 'GodKoin') + ' in MetaMask…');
      const est = BigInt(await eth.request({ method: 'eth_estimateGas', params: [{ from: account, data, value: '0x0' }] }));
      const tx = await eth.request({ method: 'eth_sendTransaction', params: [{ from: account, data, value: '0x0', gas: '0x' + (est * 12n / 10n).toString(16) }] });
      r = { tx, explorerTx: NETS[net].explorer + '/tx/' + tx }; rec[sym] = r; save(rec); render();
    }
    say('m4', 'Waiting for the network to confirm ' + sym + '…');
    const rc = await receipt(r.tx);
    if (rc.status !== '0x1') { delete rec[sym]; save(rec); throw new Error(sym + ' transaction failed on chain. Nothing was created; you can try again.'); }
    r.address = checksum(rc.contractAddress); r.block = parseInt(rc.blockNumber, 16);
    Object.assign(r, await verify(sym, r.address), { manifestHash: manifests[sym].hash, treasury: manifests[sym].treasury, explorer: NETS[net].explorer + '/address/' + r.address });
    rec[sym] = r; save(rec); render(); showBalance();
    say('m4', r.verified ? sym + ' is deployed and every check passed.' : sym + ' deployed but a check failed. Stop here and send the address to your assistant.', r.verified ? 'ok' : 'err');
  } catch (e) { say('m4', errText(e).includes('denied') ? 'You rejected the request in MetaMask. Nothing was sent.' : errText(e), 'err'); render(); }
}
$('d-AFK').onclick = () => deploy('AFK');
$('d-GDK').onclick = () => deploy('GDK');

function record(rec) {
  return { network: net === 'mainnet' ? 'mainnet' : 'sepolia', chainId: NETS[net].id, deployer: account, created: new Date().toISOString(),
    coins: Object.fromEntries(['AFK', 'GDK'].map(s => [s, { contract: s === 'AFK' ? 'AfroKoin' : 'GodKoin', address: rec[s].address, tx: rec[s].tx, block: rec[s].block, developerVault: rec[s].vault, manifestHash: rec[s].manifestHash, treasury: rec[s].treasury, verified: rec[s].verified, explorer: rec[s].explorer }])) };
}
function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
function finish(rec) {
  enable('s5'); const R = record(rec);
  const rows = [['', 'AfroKoin (AFK)', 'GodKoin (GDK)'], ['Coin address', R.coins.AFK.address, R.coins.GDK.address], ['Treasury', R.coins.AFK.treasury, R.coins.GDK.treasury], ['Developer vault', R.coins.AFK.developerVault, R.coins.GDK.developerVault], ['Genesis hash', R.coins.AFK.manifestHash, R.coins.GDK.manifestHash]];
  $('sum').replaceChildren(...rows.map((cells, i) => { const tr = document.createElement('tr'); cells.forEach((c, j) => { const td = document.createElement(i === 0 ? 'th' : 'td'); if (i && j) { if (i === 1) { const l = document.createElement('a'); l.href = R.coins[j === 1 ? 'AFK' : 'GDK'].explorer; l.target = '_blank'; l.rel = 'noopener'; l.textContent = c; td.append(l); } else { const k = document.createElement('code'); k.textContent = c; td.append(k); } } else td.textContent = c; tr.append(td); }); return tr; }));
  $('cmd').textContent = 'nucleus/scripts/go-live.sh ' + R.network + ' ' + R.coins.AFK.address + ' ' + R.coins.GDK.address + ' ' + R.coins.AFK.treasury;
  $('dl-afk').onclick = () => download('AFK' + (net === 'mainnet' ? '.mainnet' : '') + '.json', manifests.AFK.text);
  $('dl-gdk').onclick = () => download('GDK' + (net === 'mainnet' ? '.mainnet' : '') + '.json', manifests.GDK.text);
  $('dl-rec').onclick = () => download('deployments-' + R.network + '.json', JSON.stringify(R, null, 2));
  $('copy').onclick = async () => { const t = 'Network: ' + NETS[net].name + '\\nAfroKoin: ' + R.coins.AFK.address + '\\nGodKoin: ' + R.coins.GDK.address + '\\nAfroKoin treasury: ' + R.coins.AFK.treasury; try { await navigator.clipboard.writeText(t); say('m4', 'Addresses copied.', 'ok'); } catch { say('m4', t, 'ok'); } };
}
})();`;
