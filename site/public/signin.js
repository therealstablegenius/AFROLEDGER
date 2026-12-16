// AfroLedger sign-in against the shared member database (same members and sessions as join.afroledger.org).
const $ = (s) => document.querySelector(s);
const status = (t) => { const n = $('#signin-status'); n.hidden = false; n.textContent = t; };
const params = new URLSearchParams(location.search);
const back = (() => { const r = params.get('return_to') || '/'; return r.startsWith('/') && !r.startsWith('//') ? r : '/'; })();
async function api(path, body) {
  const r = await fetch('/api/auth/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Request failed.');
  return j;
}
async function browserSigner() {
  if (!window.ethereum) throw new Error('No browser wallet found. Open this page in your wallet app, install MetaMask, or use a wallet file.');
  const [wallet] = await window.ethereum.request({ method: 'eth_requestAccounts' });
  if (!wallet) throw new Error('No wallet selected.');
  return { wallet, sign: (message) => window.ethereum.request({ method: 'personal_sign', params: [message, wallet] }) };
}
async function fileSigner(form) {
  const file = form.querySelector('input[name=backup]').files[0], password = form.querySelector('input[name=password]').value;
  if (!file || !password) throw new Error('Choose your wallet file and enter its password.');
  status('Unlocking your wallet file on this device…');
  const { Wallet } = await import('/ethers.min.js');
  const w = await Wallet.fromEncryptedJson(await file.text(), password);
  return { wallet: w.address, sign: (message) => w.signMessage(message) };
}
async function run(action, getSigner, extra = {}) {
  const buttons = document.querySelectorAll('button'); buttons.forEach((b) => (b.disabled = true));
  try {
    status('Connecting wallet…');
    const s = await getSigner();
    const c = await api('challenge', { wallet: s.wallet, action });
    status('Review and sign the AfroLedger message in your wallet. No payment is requested.');
    const signature = await s.sign(c.message);
    const r = await api('verify', { id: c.id, signature, ...extra });
    status(r.existing ? 'This wallet already has a membership. Signed in.' : 'Signed in. Returning to AfroLedger…');
    location.href = back;
  } catch (e) {
    const m = e && (e.message || String(e));
    status(/password|invalid/i.test(m) && /json|wallet/i.test(m) ? 'That wallet file or password did not work.' : m);
  } finally { buttons.forEach((b) => (b.disabled = false)); }
}
function joinDetails() {
  const f = $('#join'), d = new FormData(f);
  if (!f.reportValidity()) return null;
  const programs = d.getAll('program');
  if (!programs.length) { status('Choose at least one program.'); return null; }
  return { name: String(d.get('name') || '').trim(), email: String(d.get('email') || '').trim(), programs, consent: d.get('consent') === 'on' };
}
$('#login-browser').addEventListener('click', () => run('login', browserSigner));
$('#login-file').addEventListener('submit', (e) => { e.preventDefault(); run('login', () => fileSigner(e.target)); });
$('#join').addEventListener('submit', (e) => { e.preventDefault(); const x = joinDetails(); if (x) run('register', browserSigner, x); });
$('#join-file-toggle').addEventListener('click', () => { $('#join-file').hidden = !$('#join-file').hidden; });
$('#join-file-go').addEventListener('click', () => { const x = joinDetails(); if (x) run('register', () => fileSigner($('#join-file')), x); });
fetch('/api/me').then((r) => r.json()).then((m) => { if (m && m.authenticated !== false) status('You are already signed in as ' + m.name + '. Go back to AfroLedger, or sign in with a different wallet.'); }).catch(() => {});
