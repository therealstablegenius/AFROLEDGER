// Proof-of-Reserves liability tree, compatible with OpenZeppelin MerkleProof (sorted-pair hashing)
// and ProofOfReserves.sol leaf format: keccak256(bytes.concat(keccak256(abi.encode(account, balance))))
import { ethers } from "ethers";

const coder = ethers.AbiCoder.defaultAbiCoder();

export function leafHash(account, balance) {
  return ethers.keccak256(ethers.keccak256(coder.encode(["address", "uint256"], [account, BigInt(balance)])));
}

function hashPair(a, b) {
  return BigInt(a) < BigInt(b)
    ? ethers.keccak256(ethers.concat([a, b]))
    : ethers.keccak256(ethers.concat([b, a]));
}

/**
 * @param {{account:string,balance:bigint|string|number}[]} balances customer liabilities
 * @returns {{root:string,total:bigint,proof:(account:string)=>{balance:bigint,proof:string[]}|null, leaves:string[]}}
 */
export function buildLiabilityTree(balances) {
  if (!balances.length) throw new Error("no balances");
  const entries = balances.map((b) => ({ account: ethers.getAddress(b.account), balance: BigInt(b.balance) }));
  const seen = new Set();
  for (const e of entries) {
    if (e.balance < 0n) throw new Error(`negative balance for ${e.account}`);
    if (seen.has(e.account)) throw new Error(`duplicate account ${e.account}`);
    seen.add(e.account);
  }
  const leaves = entries.map((e) => leafHash(e.account, e.balance)).sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));
  const layers = [leaves];
  while (layers.at(-1).length > 1) {
    const prev = layers.at(-1);
    const next = [];
    for (let i = 0; i < prev.length; i += 2) next.push(i + 1 < prev.length ? hashPair(prev[i], prev[i + 1]) : prev[i]);
    layers.push(next);
  }
  const root = layers.at(-1)[0];
  const total = entries.reduce((s, e) => s + e.balance, 0n);
  const byAccount = new Map(entries.map((e) => [e.account, e.balance]));

  function proof(account) {
    const a = ethers.getAddress(account);
    if (!byAccount.has(a)) return null;
    const balance = byAccount.get(a);
    let idx = layers[0].indexOf(leafHash(a, balance));
    const p = [];
    for (let l = 0; l < layers.length - 1; l++) {
      const layer = layers[l];
      const sib = idx ^ 1;
      if (sib < layer.length) p.push(layer[sib]);
      idx = idx >> 1;
    }
    return { balance, proof: p };
  }

  return { root, total, proof, leaves };
}

export function verify(root, account, balance, proof) {
  let h = leafHash(account, balance);
  for (const s of proof) h = hashPair(h, s);
  return h === root;
}
