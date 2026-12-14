// "What this contract does": a plain-language explainer for buyers.
// Reads the contract live (RPC) plus its verification status and ABI from Blockscout, then answers the
// questions buyers care about: can the creator change the art, mint more, change royalties, move my item?
import { Interface, getAddress, AbiCoder } from 'ethers';

const coder = AbiCoder.defaultAbiCoder();
const PROBE = new Interface([
  'function supportsInterface(bytes4) view returns (bool)', 'function name() view returns (string)', 'function symbol() view returns (string)',
  'function totalSupply() view returns (uint256)', 'function owner() view returns (address)', 'function maxSupply() view returns (uint256)',
  'function MAX_SUPPLY() view returns (uint256)', 'function royaltyInfo(uint256,uint256) view returns (address,uint256)', 'function paused() view returns (bool)',
  'function saleActive() view returns (bool)', 'function publicSaleActive() view returns (bool)', 'function mintActive() view returns (bool)', 'function saleIsActive() view returns (bool)', 'function isMintOpen() view returns (bool)',
  'function decimals() view returns (uint8)',
]);
const IFACE = { erc721: '0x80ac58cd', erc1155: '0xd9b67a26', erc2981: '0x2a55205a' };
const IMPL_SLOT = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc'; // EIP-1967

export const EXPLORERS = {
  'eip155:8453': { blockscout: 'https://base.blockscout.com', scan: 'https://basescan.org' },
  'eip155:84532': { blockscout: 'https://base-sepolia.blockscout.com', scan: 'https://sepolia.basescan.org' },
};

// Function-name patterns from the verified ABI. Names are a strong hint, not proof: the disclaimer says so.
const RULES = {
  metadata: /^(set|update|change)(Base)?(Token)?(URI|Uri|Metadata|BaseURL|Prefix|Suffix)/,
  freeze: /^(freeze|lock|permanent|seal)(Metadata|URI|Uri|All)?/i,
  mint: /^(mint|safeMint|ownerMint|teamMint|devMint|adminMint|airdrop|reserve|mintTo|mintBatch|batchMint|giveaway)/i,
  supply: /^(set|increase|update|change|raise)(Max)?(Supply|CollectionSize|TotalSupply)/i,
  royalty: /^(set|update|change)(Default)?(Token)?Royalt/i,
  pause: /^(pause|unpause|setPaused|togglePause|emergencyPause)/i,
  force: /^(force|admin|owner|seize|confiscate)(Transfer|Burn|Move|Take)/i,
  rescue: /^(rescue|recover|sweep)/i,
  burnFrom: /^(burnFrom|adminBurn|ownerBurn)/i,
  block: /(blacklist|blocklist|denylist|setOperatorFilter|setTransferValidator|restrictTransfer)/i,
  withdraw: /^withdraw/i,
};

export function classify(abi = []) {
  const writes = abi.filter(f => f.type === 'function' && !['view', 'pure'].includes(f.stateMutability)).map(f => f.name);
  const has = k => writes.filter(n => RULES[k].test(n));
  return Object.fromEntries(Object.keys(RULES).map(k => [k, has(k)]));
}

const short = a => a ? a.slice(0, 6) + '...' + a.slice(-4) : a;
const pct = bps => (Number(bps) / 100).toFixed(2).replace(/\.?0+$/, '') + '%';

export async function explainContract({ address, network, rpc, fetcher = fetch }) {
  let addr; try { addr = getAddress(String(address)); } catch { throw new Error('not a valid address'); }
  const ex = EXPLORERS[network]; if (!ex) throw new Error('unsupported network ' + network);
  const code = await rpc('eth_getCode', [addr, 'latest']);
  if (!code || code === '0x') throw new Error('no contract at this address on ' + network);

  const call = async (fn, args = []) => {
    try { const out = await rpc('eth_call', [{ to: addr, data: PROBE.encodeFunctionData(fn, args) }, 'latest']); return out && out !== '0x' ? PROBE.decodeFunctionResult(fn, out) : null; } catch { return null; }
  };
  const supports = async id => (await call('supportsInterface', [id]))?.[0] === true;
  const [is721, is1155, is2981] = await Promise.all([supports(IFACE.erc721), supports(IFACE.erc1155), supports(IFACE.erc2981)]);
  const [name, symbol, total, owner, max1, max2, royalty, paused, decimals, ...sale] = await Promise.all([
    call('name'), call('symbol'), call('totalSupply'), call('owner'), call('maxSupply'), call('MAX_SUPPLY'), call('royaltyInfo', [1n, 10000n]), call('paused'), call('decimals'),
    call('saleActive'), call('publicSaleActive'), call('mintActive'), call('saleIsActive'), call('isMintOpen'),
  ]);
  let impl = null;
  try { const s = await rpc('eth_getStorageAt', [addr, IMPL_SLOT, 'latest']); const a = coder.decode(['address'], s)[0]; if (!/^0x0{40}$/i.test(a)) impl = a; } catch {}

  // Explorer: verification badge and the verified ABI (implementation ABI for proxies).
  let verified = false, contractName = null, abi = [];
  const bs = async p => { const r = await fetcher(ex.blockscout + '/api/v2/' + p, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) }); return r.ok ? r.json() : null; };
  try {
    const sc = await bs('smart-contracts/' + addr);
    if (sc) { verified = !!sc.is_verified; contractName = sc.name || null; abi = sc.abi || []; impl = impl || sc.implementations?.[0]?.address_hash || sc.implementations?.[0]?.address || null; }
    if (impl) { const si = await bs('smart-contracts/' + impl); if (si?.abi) abi = si.abi; if (si && !si.is_verified) verified = false; }
  } catch {}
  const f = classify(abi);

  const standard = is1155 ? 'ERC-1155' : is721 ? 'ERC-721' : decimals ? 'ERC-20' : 'unknown';
  const kind = standard === 'ERC-1155' ? 'multi-edition NFT collection' : standard === 'ERC-721' ? 'NFT collection (one of a kind items)' : standard === 'ERC-20' ? 'token' : 'contract';
  const ownerAddr = owner?.[0] && !/^0x0{40}$/i.test(owner[0]) ? owner[0] : null;
  const maxSupply = (max1 || max2)?.[0];
  const mintOpen = sale.find(x => x)?.[0];
  const points = [], redFlags = [];
  const P = (q, a, level = 'ok') => points.push({ question: q, answer: a, level });

  P('Is the code verified on the explorer?', verified ? 'Yes. Anyone can read the published source code.' : 'No. The source code is not published, so nobody can confirm what it does.', verified ? 'ok' : 'risk');
  if (!verified) redFlags.push('Source code is not verified on the explorer.');
  P('Who controls it?', ownerAddr ? `An owner wallet (${short(ownerAddr)}) has admin powers.` : owner ? 'Ownership has been renounced. No single wallet has admin powers.' : 'No standard owner found. Admin roles may exist; check the source.', ownerAddr ? 'caution' : 'ok');
  if (impl) { P('Can the code be replaced?', `Yes. This is an upgradeable proxy. Whoever controls upgrades can swap in new code (current code at ${short(impl)}).`, 'risk'); redFlags.push('Upgradeable: the rules can be changed after you buy.'); }
  else P('Can the code be replaced?', 'No upgrade mechanism detected. The code is fixed.', 'ok');

  if (standard === 'ERC-721' || standard === 'ERC-1155') {
    const meta = f.metadata.length ? (f.freeze.length ? `An admin can change where the art and metadata point (${f.metadata[0]}), and there is a way to freeze it (${f.freeze[0]}). Check whether it has been frozen.` : `An admin can change where the art and metadata point (${f.metadata[0]}), so the images could change later.`) : abi.length ? 'No function to change the art or metadata link was found.' : 'Unknown without verified code.';
    P('Can the creator change the art later?', meta, f.metadata.length && !f.freeze.length ? 'caution' : abi.length ? 'ok' : 'caution');
    const supplyText = [total ? `${total[0]} minted so far` : null, maxSupply != null ? `maximum supply ${maxSupply}` : (standard === 'ERC-721' ? 'no maximum supply found' : null)].filter(Boolean).join(', ');
    let mintAns = (supplyText ? supplyText[0].toUpperCase() + supplyText.slice(1) + '. ' : '') + (f.mint.length ? `Has a mint function (${f.mint[0]}).` : abi.length ? 'No function named like mint was found.' : '');
    if (f.supply.length) { mintAns += ` An admin can change the maximum supply (${f.supply[0]}).`; redFlags.push('An admin can raise the maximum supply.'); }
    if (f.mint.length && maxSupply == null && standard === 'ERC-721') redFlags.push('Mint function with no maximum supply found: unlimited minting may be possible.');
    P('Can they mint more?', mintAns.trim() || 'Unknown.', f.supply.length || (f.mint.length && maxSupply == null) ? 'risk' : 'ok');
    if (mintOpen !== undefined) P('Is minting open?', mintOpen ? 'Yes, minting is currently open.' : 'No, minting is currently closed.', 'ok');
  }
  const royaltyText = is2981 && royalty ? `Royalties are ${pct(royalty[1])} of each sale, paid to ${short(royalty[0])}${f.royalty.length ? `. An admin can change this (${f.royalty[0]})` : ''}. Marketplaces choose whether to honor on-chain royalties.` : 'No on-chain royalty standard (ERC-2981) found.';
  if (standard !== 'ERC-20') P('How do royalties work?', royaltyText, f.royalty.length ? 'caution' : 'ok');
  if (f.force.length || f.burnFrom.length) { const fn = [...f.force, ...f.burnFrom][0]; P(standard === 'ERC-20' ? 'Can an admin take or destroy my tokens?' : 'Can an admin take or destroy my item?', `Possibly. There is an admin function (${fn}) that may move or burn holders\u2019 tokens.`, 'risk'); redFlags.push(`Admin function ${fn} may move or burn holders' tokens.`); }
  if (f.rescue.length) P('What does the rescue function do?', `${f.rescue[0]} usually lets an admin recover tokens sent to the contract by mistake. It normally cannot touch tokens in your wallet; confirm in the source.`, 'ok');
  if (f.block.length) { P('Can transfers be blocked?', `Yes. An admin can block specific wallets or restrict who can trade (${f.block[0]}).`, 'caution'); }
  if (f.pause.length || paused) P('Can it be paused?', `${paused?.[0] ? 'It is paused right now. ' : ''}An admin can pause it${f.pause[0] ? ` (${f.pause[0]})` : ''}, which can stop transfers or sales.`, paused?.[0] ? 'risk' : 'caution');

  const label = name?.[0] ? `${name[0]}${symbol?.[0] ? ' (' + symbol[0] + ')' : ''}` : contractName || short(addr);
  const summary = [
    `${label} is ${standard === 'unknown' ? 'a smart contract of unknown type' : `a standard ${standard} ${kind}`}${verified ? ' with verified source code' : ' whose source code is not verified'}.`,
    standard !== 'ERC-20' ? (total && maxSupply != null ? `${total[0]} have been minted out of a maximum of ${maxSupply}.` : maxSupply != null ? `It has a maximum supply of ${maxSupply}.` : total ? `${total[0]} have been minted so far.` : null) : null,
    impl ? 'It is upgradeable, so its rules can change.' : null,
    f.metadata.length && standard !== 'ERC-20' ? 'An admin can change the metadata link.' : null,
    standard !== 'ERC-20' && is2981 && royalty ? `Royalties are ${pct(royalty[1])} to ${short(royalty[0])}.` : null,
    mintOpen !== undefined ? `Minting is currently ${mintOpen ? 'open' : 'closed'}.` : null,
  ].filter(Boolean).slice(0, 4).join(' ');

  return {
    address: addr, network, standard, name: name?.[0] || contractName, symbol: symbol?.[0] || null, verified, upgradeable: !!impl, owner: ownerAddr,
    summary, points, redFlags,
    explorer: { verified: verified ? 'Verified' : 'Not verified', blockscout: `${ex.blockscout}/address/${addr}?tab=contract`, basescan: `${ex.scan}/address/${addr}#code` },
    disclaimer: 'This is an automated summary based on the contract\u2019s live state and function names. It can miss things. Always check the verified source code on the blockchain explorer for the full details.',
    steps: { foundOnChain: true, explorerChecked: true, verified, functionsRead: abi.filter(x => x.type === 'function').length, translated: true },
    checkedAt: new Date().toISOString(),
  };
}
