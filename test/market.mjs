// Folded in from the reference package (afroledger-marketplace-v0.1). Tests for its AgentRegistry,
// ServiceEscrow, GPU vouchers and ModelRoyaltyRouter are omitted: this repo keeps its own versions
// (AgentRegistry, TaskEscrow, ComputeVoucher, ModelRoyaltySplitter), tested in test/nucleus.cjs.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { ethers } from "ethers";
import { setup, deploy, increaseTime, now, id, b32, expectRevert } from "./market-helpers.mjs";
import { buildLiabilityTree } from "../nucleus/venue/src/por/merkle.js";

const US = "0x5553";
const Tier = { NONE: 0, BASIC: 1, VERIFIED: 2, ACCREDITED: 3, INSTITUTIONAL: 4 };
const USDC = (n) => ethers.parseUnits(String(n), 6);
const MAX = ethers.MaxUint256;

let ctx;

before(async () => {
  const { provider, signers, raw } = await setup(9);
  const [admin, seller, buyer, agentOwner, agent, sessionKey, treasury, artist, stranger] = signers;
  const addr = async (s) => s.getAddress();
  const A = {};
  for (const [k, s] of Object.entries({ admin, seller, buyer, agentOwner, agent, sessionKey, treasury, artist, stranger })) A[k] = await addr(s);

  const usdc = await deploy(admin, "MockUSDC");
  const compliance = await deploy(admin, "ComplianceRegistry", A.admin);
  const market = await deploy(admin, "AfroMarket", A.admin, await compliance.getAddress(), A.treasury, 250);
  await (await market.setPaymentToken(await usdc.getAddress(), true)).wait();

  for (const who of [A.seller, A.buyer, A.agentOwner, A.artist]) {
    await (await compliance.setIdentity(who, Tier.VERIFIED, US, 0)).wait();
  }
  for (const who of [A.buyer, A.agentOwner, A.seller]) await (await usdc.mint(who, USDC(100_000))).wait();

  ctx = { provider, signers, raw, A, usdc, compliance, market };
});

test("goods & services: escrow -> ship -> confirm pays seller minus 2.5% fee", async () => {
  const { A, signers, usdc, market } = ctx;
  const [, seller, buyer] = signers;
  const u = await usdc.getAddress();
  await (await market.connect(seller).listGoods(u, USDC(40), 10, "ipfs://shea-butter")).wait();
  await (await usdc.connect(buyer).approve(await market.getAddress(), MAX)).wait();
  const before = await usdc.balanceOf(A.seller);
  await (await market.connect(buyer).buy(1, 2, USDC(80))).wait();
  assert.equal(await usdc.balanceOf(await market.getAddress()), USDC(80)); // held in escrow
  await (await market.connect(seller).markShipped(1, "USPS 9400...")).wait();
  await (await market.connect(buyer).confirmDelivery(1)).wait();
  assert.equal((await usdc.balanceOf(A.seller)) - before, USDC(78));
  assert.equal(await usdc.balanceOf(A.treasury), USDC(2));
});

test("goods: price-move guard and dispute split by arbiter", async () => {
  const { A, signers, usdc, market } = ctx;
  const [admin, seller, buyer] = signers;
  await expectRevert(market.connect(buyer).buy(1, 1, USDC(39)), "price moved");
  await (await market.connect(buyer).buy(1, 1, USDC(40))).wait(); // order 2
  await (await market.connect(buyer).dispute(2, "arrived damaged")).wait();
  const b0 = await usdc.balanceOf(A.buyer);
  await (await market.connect(admin).resolveDispute(2, 5_000)).wait();
  assert.equal((await usdc.balanceOf(A.buyer)) - b0, USDC(20));
});

test("compliance: no KYC, sanctions, and disabled RWA class are blocked", async () => {
  const { A, signers, usdc, market, compliance } = ctx;
  const [admin, , , , , , , , stranger] = signers;
  await (await usdc.mint(A.stranger, USDC(100))).wait();
  await (await usdc.connect(stranger).approve(await market.getAddress(), MAX)).wait();
  await expectRevert(market.connect(stranger).buy(1, 1, USDC(40)), "kyc tier too low");
  await (await compliance.setIdentity(A.stranger, Tier.VERIFIED, US, 0)).wait();
  await (await compliance.setSanctioned(A.stranger, true)).wait();
  await expectRevert(market.connect(stranger).buy(1, 1, USDC(40)), "sanctioned");
  const [ok, reason] = await compliance.canTransact(A.buyer, id("RWA_SECURITY"));
  assert.equal(ok, false);
  assert.equal(reason, "asset class disabled");
  // agent inherits owner's status
  await (await compliance.connect(signers[3]).linkAgent(A.sessionKey)).wait();
  assert.equal((await compliance.canTransact(A.sessionKey, id("GOODS_SERVICES")))[0], true);
});

test("NFT: atomic sale honors ERC-2981 royalty and venue fee", async () => {
  const { A, signers, usdc, market } = ctx;
  const [admin, seller, buyer] = signers;
  const nft = await deploy(admin, "MockNFT");
  await (await nft.mint(A.seller, A.artist, 500)).wait(); // 5% royalty to artist
  await (await nft.connect(seller).approve(await market.getAddress(), 1)).wait();
  const tx = await market.connect(seller).listAsset(await nft.getAddress(), 1, 1, await usdc.getAddress(), USDC(1000), id("NFT"), "ipfs://beat-tape-001");
  await tx.wait();
  const listingId = (await market.nextListingId()) - 1n;
  const s0 = await usdc.balanceOf(A.seller);
  await (await market.connect(buyer).buy(listingId, 1, USDC(1000))).wait();
  assert.equal(await nft.ownerOf(1), A.buyer);
  assert.equal(await usdc.balanceOf(A.artist), USDC(50));
  assert.equal((await usdc.balanceOf(A.seller)) - s0, USDC(925));
});

test("AgentAccount: session key spend cap, counterparty allowlist, hourly reset, freeze", async () => {
  const { provider, A, signers, usdc } = ctx;
  const [admin, seller, buyer, agentOwner, , sessionKey] = signers;
  const acct = await deploy(agentOwner, "AgentAccount", "0x0000000071727De22E5E9d8BAf0edAc6f37da032", A.agentOwner, A.admin);
  const acctAddr = await acct.getAddress();
  const u = await usdc.getAddress();
  await (await usdc.mint(acctAddr, USDC(1000))).wait();
  const t = await now(provider);
  await (await acct.grantSession(A.sessionKey, t - 10, t + 86400, true)).wait();
  await (await acct.setAllowedTarget(A.sessionKey, u, true)).wait();
  await (await acct.setSpendLimit(A.sessionKey, u, USDC(5))).wait();
  await (await acct.setCounterparty(A.sessionKey, A.seller, true)).wait();
  const xfer = (to, n) => usdc.interface.encodeFunctionData("transfer", [to, USDC(n)]);

  await (await acct.connect(sessionKey).executeWithSession(u, 0, xfer(A.seller, 3))).wait();
  await expectRevert(acct.connect(sessionKey).executeWithSession.staticCall(u, 0, xfer(A.seller, 3)), "PolicyViolation");
  await expectRevert(acct.connect(sessionKey).executeWithSession.staticCall(u, 0, xfer(A.buyer, 1)), "PolicyViolation");
  await expectRevert(acct.connect(sessionKey).executeWithSession.staticCall(acctAddr, 0, "0x"), "PolicyViolation");
  await expectRevert(acct.connect(sessionKey).executeWithSession.staticCall(u, 0, usdc.interface.encodeFunctionData("transferFrom", [acctAddr, A.seller, 1])), "PolicyViolation");
  await increaseTime(provider, 3601);
  await (await acct.connect(sessionKey).executeWithSession(u, 0, xfer(A.seller, 5))).wait();
  await (await acct.connect(admin).freeze()).wait(); // guardian
  await increaseTime(provider, 3601);
  await expectRevert(acct.connect(sessionKey).executeWithSession.staticCall(u, 0, xfer(A.seller, 1)), "PolicyViolation");
  assert.equal(await usdc.balanceOf(acctAddr), USDC(992));
  ctx.acct = acct;
});

test("AgentAccount: treasury rebalance sweeps idle funds to vault and tops up hot wallet", async () => {
  const { A, signers, usdc, acct } = ctx;
  const [admin, , , agentOwner] = signers;
  const vault = await deploy(admin, "MockVault", await usdc.getAddress());
  const hot = ethers.Wallet.createRandom().address;
  await (await acct.connect(agentOwner).setTreasuryConfig({
    token: await usdc.getAddress(), vault: await vault.getAddress(),
    floor: USDC(50), ceiling: USDC(150), hotWallet: hot, hotFloor: USDC(1), hotTarget: USDC(10),
  })).wait();
  await (await acct.connect(admin).rebalance()).wait(); // permissionless keeper
  assert.equal(await usdc.balanceOf(hot), USDC(10));
  assert.equal(await usdc.balanceOf(await acct.getAddress()), USDC(100)); // back to band midpoint
  assert.equal(await vault.maxWithdraw(await acct.getAddress()), USDC(882));
});

test("PaymentStream: per-second stream stops instantly and refunds remainder", async () => {
  const { provider, A, signers, usdc } = ctx;
  const [admin, seller, buyer] = signers;
  const ps = await deploy(admin, "PaymentStream");
  await (await usdc.connect(buyer).approve(await ps.getAddress(), MAX)).wait();
  await (await ps.connect(buyer).create(A.seller, await usdc.getAddress(), 1000, USDC(36))).wait(); // $0.001/s
  await increaseTime(provider, 99);
  const s0 = await usdc.balanceOf(A.seller);
  await (await ps.connect(buyer).stop(1)).wait();
  const paid = (await usdc.balanceOf(A.seller)) - s0;
  assert.ok(paid >= 98_000n && paid <= 102_000n, `paid ${paid}`);
  assert.equal(await usdc.balanceOf(await ps.getAddress()), 0n);
});

test("IntentSettlement: solver fills a signed agent intent atomically", async () => {
  const { A, signers, raw, usdc, provider } = ctx;
  const [admin, solver, buyer] = signers;
  const s = await deploy(admin, "IntentSettlement");
  const render = await deploy(admin, "MockToken", "Render", "RENDER");
  await (await render.mint(A.seller, ethers.parseEther("1000"))).wait();
  await (await usdc.connect(buyer).approve(await s.getAddress(), MAX)).wait();
  await (await render.connect(solver).approve(await s.getAddress(), MAX)).wait();
  const net = await provider.getNetwork();
  const intent = {
    agent: A.buyer, tokenIn: await usdc.getAddress(), maxAmountIn: USDC(80), tokenOut: await render.getAddress(),
    minAmountOut: ethers.parseEther("10"), serviceHash: ethers.ZeroHash, solver: ethers.ZeroAddress,
    nonce: 1n, deadline: BigInt((await now(provider)) + 600),
  };
  const domain = { name: "AFROLEDGER Intents", version: "1", chainId: net.chainId, verifyingContract: await s.getAddress() };
  const types = { Intent: [
    { name: "agent", type: "address" }, { name: "tokenIn", type: "address" }, { name: "maxAmountIn", type: "uint256" },
    { name: "tokenOut", type: "address" }, { name: "minAmountOut", type: "uint256" }, { name: "serviceHash", type: "bytes32" },
    { name: "solver", type: "address" }, { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" }] };
  const sig = await raw[2].signTypedData(domain, types, intent);
  await expectRevert(s.connect(solver).fill(intent, sig, USDC(81), ethers.parseEther("10"), ethers.ZeroHash), "too expensive");
  await (await s.connect(solver).fill(intent, sig, USDC(75), ethers.parseEther("10"), ethers.ZeroHash)).wait();
  assert.equal(await render.balanceOf(A.buyer), ethers.parseEther("10"));
  await expectRevert(s.connect(solver).fill(intent, sig, USDC(75), ethers.parseEther("10"), ethers.ZeroHash), "nonce");
});

test("ProofOfReserves: customer inclusion proof + live solvency ratio", async () => {
  const { A, signers, usdc } = ctx;
  const [admin] = signers;
  const por = await deploy(admin, "ProofOfReserves", A.admin);
  const custody = ethers.Wallet.createRandom().address;
  const u = await usdc.getAddress();
  await (await usdc.mint(custody, USDC(1_050))).wait();
  await (await por.addCustodyAddress(u, custody)).wait();
  const tree = buildLiabilityTree([
    { account: A.buyer, balance: USDC(400) }, { account: A.seller, balance: USDC(300) },
    { account: A.artist, balance: USDC(200) }, { account: A.agentOwner, balance: USDC(100) }, { account: A.stranger, balance: USDC(0) },
  ]);
  await (await por.publish(u, tree.root, tree.total, 0, ethers.ZeroHash)).wait();
  for (const who of [A.buyer, A.artist, A.stranger]) {
    const p = tree.proof(who);
    assert.equal(await por.verifyInclusion(u, 0, who, p.balance, p.proof), true);
  }
  assert.equal(await por.verifyInclusion(u, 0, A.buyer, USDC(999), tree.proof(A.buyer).proof), false);
  const [, , ratio] = await por.solvency(u);
  assert.equal(ratio, 10_500n);
});

test("AgentAccount: ERC-4337 validateUserOp accepts owner + scoped session ops, rejects out-of-policy", async () => {
  const { provider, A, signers, raw, usdc } = ctx;
  const [admin, , , agentOwner] = signers;
  // admin EOA plays the EntryPoint so we can call validateUserOp directly
  const acct = await deploy(agentOwner, "AgentAccount", A.admin, A.agentOwner, ethers.ZeroAddress);
  const u = await usdc.getAddress();
  const t = await now(provider);
  await (await acct.grantSession(A.sessionKey, t, t + 3600, false)).wait();
  await (await acct.setAllowedTarget(A.sessionKey, u, true)).wait();
  const op = (callData, signature) => ({
    sender: ethers.ZeroAddress, nonce: 0, initCode: "0x", callData, accountGasLimits: ethers.ZeroHash,
    preVerificationGas: 0, gasFees: ethers.ZeroHash, paymasterAndData: "0x", signature,
  });
  const userOpHash = id("userop-1");
  const sign = (w) => w.signMessage(ethers.getBytes(userOpHash));
  const xfer = usdc.interface.encodeFunctionData("transfer", [A.seller, 1]);
  const sessionCall = acct.interface.encodeFunctionData("executeAsSession", [A.sessionKey, u, 0, xfer]);
  const badTarget = acct.interface.encodeFunctionData("executeAsSession", [A.sessionKey, A.seller, 0, "0x"]);
  const ownerCall = acct.interface.encodeFunctionData("execute", [u, 0, xfer]);

  const vd = await acct.connect(admin).validateUserOp.staticCall(op(sessionCall, await sign(raw[5])), userOpHash, 0);
  assert.equal(vd & ((1n << 160n) - 1n), 0n);                // signature ok
  assert.equal((vd >> 160n) & ((1n << 48n) - 1n), BigInt(t + 3600)); // validUntil returned to EntryPoint
  assert.equal(await acct.connect(admin).validateUserOp.staticCall(op(badTarget, await sign(raw[5])), userOpHash, 0), 1n);
  assert.equal(await acct.connect(admin).validateUserOp.staticCall(op(ownerCall, await sign(raw[5])), userOpHash, 0), 1n);
  assert.equal(await acct.connect(admin).validateUserOp.staticCall(op(ownerCall, await sign(raw[3])), userOpHash, 0), 0n);
  await expectRevert(acct.connect(raw[5]).validateUserOp.staticCall(op(ownerCall, "0x"), userOpHash, 0), "NotAuthorized");
});

test("x402 on-chain settlement: agent's signed EIP-3009 authorization moves USDC to the seller", async () => {
  const { A, signers, raw, usdc } = ctx;
  const { paymentRequirements, signPayment, verifyPayment, settlers } = await import("../nucleus/venue/src/x402/index.js");
  const agentWallet = ethers.Wallet.createRandom();
  await (await usdc.mint(agentWallet.address, USDC(1))).wait();
  const req = paymentRequirements({ price: "0.0005", payTo: A.seller, asset: await usdc.getAddress(), network: "localhost", resource: "http://api/v1/premium/route" });
  const header = await signPayment(agentWallet, req, { now: await now(ctx.provider) });
  const v = verifyPayment(header, req, { now: await now(ctx.provider) });
  assert.equal(v.valid, true);
  const s0 = await usdc.balanceOf(A.seller);
  const r = await settlers.direct(raw[0])(v.payload, req); // facilitator pays gas, agent needs no ETH
  assert.ok(r.transaction);
  assert.equal((await usdc.balanceOf(A.seller)) - s0, 500n); // $0.0005
  await expectRevert(settlers.direct(raw[0])(v.payload, req), "used");
});
