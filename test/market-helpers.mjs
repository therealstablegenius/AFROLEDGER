// Test helpers for the folded-in Nucleus market contracts (AfroMarket, PaymentStream, IntentSettlement,
// ProofOfReserves, ComplianceRegistry, AgentAccount). Uses this repo's own compiler (scripts/compile.cjs)
// plus test-only mocks from test/mocks. Production builds never include the mocks.
import ganache from "ganache";
import { ethers } from "ethers";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { compile } = require("../scripts/compile.cjs");
let built;
export function artifact(name) {
  built ??= compile(["test/mocks"]);
  for (const file of Object.values(built)) if (file[name]) {
    const c = file[name];
    return { abi: c.abi, bytecode: "0x" + c.evm.bytecode.object };
  }
  throw new Error(`no artifact ${name}`);
}

export async function setup(nAccounts = 8) {
  const wallets = Array.from({ length: nAccounts }, () => ethers.Wallet.createRandom());
  const eip1193 = ganache.provider({
    logging: { quiet: true },
    chain: { hardfork: "shanghai", chainId: 1337, vmErrorsOnRPCResponse: true },
    wallet: { accounts: wallets.map((w) => ({ secretKey: w.privateKey, balance: "0x" + (10n ** 21n).toString(16) })) },
  });
  const provider = new ethers.BrowserProvider(eip1193, undefined, { cacheTimeout: -1 });
  const signers = wallets.map((w) => new ethers.Wallet(w.privateKey, provider));
  const raw = wallets.map((w) => new ethers.Wallet(w.privateKey, provider));
  return { provider, signers, raw, eip1193 };
}

export async function deploy(signer, name, ...args) {
  const a = artifact(name);
  const c = await new ethers.ContractFactory(a.abi, a.bytecode, signer).deploy(...args);
  await c.waitForDeployment();
  return c;
}
export async function increaseTime(provider, seconds) {
  await provider.send("evm_increaseTime", [seconds]);
  await provider.send("evm_mine", []);
}
export async function now(provider) { return (await provider.getBlock("latest")).timestamp; }
export const id = (s) => ethers.keccak256(ethers.toUtf8Bytes(s));
export const b32 = (s) => ethers.encodeBytes32String(s);
export async function expectRevert(p, msg) {
  try { await (await p).wait?.(); } catch (e) {
    const text = [e.shortMessage, e.reason, e.message, e.info?.error?.message, JSON.stringify(e.revert ?? "")].join(" | ");
    if (msg && !text.includes(msg)) throw new Error(`reverted, but expected "${msg}" in: ${text}`);
    return;
  }
  throw new Error(`expected revert${msg ? ` "${msg}"` : ""}`);
}
