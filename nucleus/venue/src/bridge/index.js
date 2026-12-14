// Native cross-chain bridging through established messaging layers.
// AFROLEDGER does not run its own bridge validator set (bridges are the most-exploited contracts in crypto).
// Route transfers through audited protocols instead and keep this adapter thin:
//   - Circle CCTP for native USDC burn-and-mint (no wrapped USDC)
//   - Chainlink CCIP for general token + message transfers
import { ethers } from "ethers";

export const CHAINS = {
  ethereum: { chainId: 1, cctpDomain: 0 },
  avalanche: { chainId: 43114, cctpDomain: 1 },
  optimism: { chainId: 10, cctpDomain: 2 },
  arbitrum: { chainId: 42161, cctpDomain: 3 },
  base: { chainId: 8453, cctpDomain: 6 },
  polygon: { chainId: 137, cctpDomain: 7 },
};

const TOKEN_MESSENGER_ABI = [
  "function depositForBurn(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken) returns (uint64 nonce)",
];

/** USDC via CCTP: burn on source, attestation from Circle, mint on destination. */
export class CctpBridge {
  constructor({ signer, tokenMessenger, usdc }) {
    this.signer = signer;
    this.messenger = new ethers.Contract(tokenMessenger, TOKEN_MESSENGER_ABI, signer);
    this.usdc = usdc;
  }
  async send({ amount, toChain, recipient }) {
    const dest = CHAINS[toChain];
    if (!dest) throw new Error(`unsupported chain ${toChain}`);
    const mintRecipient = ethers.zeroPadValue(ethers.getAddress(recipient), 32);
    const erc20 = new ethers.Contract(this.usdc, ["function approve(address,uint256) returns (bool)"], this.signer);
    await (await erc20.approve(await this.messenger.getAddress(), amount)).wait();
    const tx = await this.messenger.depositForBurn(amount, dest.cctpDomain, mintRecipient, this.usdc);
    const rc = await tx.wait();
    // Next step: poll Circle's attestation API for the message hash, then call receiveMessage on the destination chain.
    return { sourceTx: rc.hash, toChain, status: "burned_awaiting_attestation" };
  }
}

/** Plan which rail to use for a transfer. */
export function planBridge({ asset, fromChain, toChain }) {
  if (fromChain === toChain) return { rail: "none" };
  if (asset === "USDC" && CHAINS[fromChain] && CHAINS[toChain]) return { rail: "cctp", note: "native burn/mint, no wrapped asset" };
  return { rail: "ccip", note: "Chainlink CCIP lock/release or burn/mint pool for this token" };
}
