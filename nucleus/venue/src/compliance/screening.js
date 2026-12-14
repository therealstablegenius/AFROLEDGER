// Automated compliance: KYC intake, sanctions/AML screening, transaction risk rules, Travel Rule flags,
// and sync of results to the on-chain ComplianceRegistry.
// Plug a real KYC vendor (Persona, Sumsub, Onfido, ...) into `kycWebhook`, and load the official
// OFAC SDN digital-currency address list + any other lists into `SanctionsList`.
import fs from "node:fs";
import { ethers } from "ethers";

export const TIER = { NONE: 0, BASIC: 1, VERIFIED: 2, ACCREDITED: 3, INSTITUTIONAL: 4 };
export const ASSET_CLASS = Object.fromEntries(
  ["GOODS_SERVICES", "NFT", "CRYPTO", "COMPUTE", "RWA_SECURITY", "DERIVATIVE", "PREDICTION"].map((c) => [c, ethers.id(c)])
);

export class SanctionsList {
  constructor() {
    this.addresses = new Map(); // lowercase address -> source
    this.names = new Set();
  }
  /** CSV/text with one address or name per line; lines starting with # ignored. */
  loadFile(file, source = file) {
    for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) this.add(raw, source);
    return this;
  }
  add(entry, source = "manual") {
    const v = String(entry).split(",")[0].trim();
    if (!v || v.startsWith("#")) return;
    if (/^0x[0-9a-fA-F]{40}$/.test(v) || /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/.test(v) || /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)) {
      this.addresses.set(v.toLowerCase(), source);
    } else {
      this.names.add(v.toUpperCase());
    }
  }
  hitAddress(addr) {
    const s = this.addresses.get(String(addr).toLowerCase());
    return s ? { hit: true, source: s } : { hit: false };
  }
  hitName(name) {
    return this.names.has(String(name).toUpperCase().trim());
  }
}

export class ComplianceService {
  /**
   * @param {{sanctions: SanctionsList, registry?: ethers.Contract, travelRuleUsd?: number, largeTxUsd?: number,
   *          velocityUsdPerDay?: number}} opts
   */
  constructor({ sanctions = new SanctionsList(), registry = null, travelRuleUsd = 3000, largeTxUsd = 10_000, velocityUsdPerDay = 50_000 } = {}) {
    Object.assign(this, { sanctions, registry, travelRuleUsd, largeTxUsd, velocityUsdPerDay });
    this.identities = new Map(); // address -> {tier, jurisdiction, expiresAt, name, agentOwner}
    this.flow = new Map();       // address -> [{ts, usd}]
    this.blocked = new Map();    // `${class}:${jurisdiction}` -> true
    this.audit = [];
  }

  log(event) {
    const e = { ts: new Date().toISOString(), ...event };
    this.audit.push(e);
    return e;
  }

  /** Vendor webhook payload -> tier. Never store document images here; keep the vendor reference only. */
  async kycWebhook({ address, status, level, jurisdiction, name, vendorRef, expiresAt }) {
    const addr = ethers.getAddress(address);
    const tier = status !== "approved" ? TIER.NONE : ({ basic: TIER.BASIC, full: TIER.VERIFIED, accredited: TIER.ACCREDITED, institutional: TIER.INSTITUTIONAL }[level] ?? TIER.BASIC);
    const sanctioned = this.sanctions.hitAddress(addr).hit || (name && this.sanctions.hitName(name));
    const id = { tier, jurisdiction: (jurisdiction || "").toUpperCase(), expiresAt: expiresAt || 0, name, vendorRef, sanctioned: !!sanctioned };
    this.identities.set(addr, id);
    this.log({ event: "kyc.update", address: addr, tier, jurisdiction: id.jurisdiction, sanctioned: id.sanctioned, vendorRef });
    if (this.registry) {
      const j = ethers.hexlify(ethers.toUtf8Bytes(id.jurisdiction.padEnd(2, " ").slice(0, 2)));
      await (await this.registry.setIdentity(addr, tier, j, id.expiresAt)).wait();
      if (id.sanctioned) await (await this.registry.setSanctioned(addr, true)).wait();
    }
    return id;
  }

  linkAgent(agent, owner) {
    const a = ethers.getAddress(agent);
    const cur = this.identities.get(a) || { tier: TIER.NONE };
    this.identities.set(a, { ...cur, agentOwner: ethers.getAddress(owner) });
  }

  blockJurisdiction(assetClass, jurisdiction, blocked = true) {
    this.blocked.set(`${assetClass}:${jurisdiction.toUpperCase()}`, blocked);
  }

  /** Mirrors ComplianceRegistry.canTransact plus off-chain AML rules. */
  screenTransaction({ from, to, usd, assetClass = "CRYPTO", minTier = TIER.VERIFIED }) {
    const flags = [];
    let decision = "allow";
    for (const [role, who] of [["from", from], ["to", to]]) {
      if (!who) continue;
      const addr = ethers.getAddress(who);
      if (this.sanctions.hitAddress(addr).hit) { flags.push(`${role}:sanctions-address`); decision = "block"; }
      const id = this.identities.get(addr);
      const subject = id?.agentOwner ? this.identities.get(id.agentOwner) : id;
      if (id?.sanctioned || subject?.sanctioned) { flags.push(`${role}:sanctioned`); decision = "block"; }
      if (role === "from") {
        if (!subject || subject.tier < minTier) { flags.push("from:kyc-tier"); decision = "block"; }
        if (subject?.expiresAt && subject.expiresAt * 1000 < Date.now()) { flags.push("from:kyc-expired"); decision = "block"; }
        if (subject && this.blocked.get(`${assetClass}:${subject.jurisdiction}`)) { flags.push("from:jurisdiction"); decision = "block"; }
        // velocity (rolling 24h)
        const now = Date.now();
        const hist = (this.flow.get(addr) || []).filter((x) => now - x.ts < 86_400_000);
        const day = hist.reduce((s, x) => s + x.usd, 0) + usd;
        if (day > this.velocityUsdPerDay && decision !== "block") { flags.push("velocity"); decision = "review"; }
        if (decision === "allow") { hist.push({ ts: now, usd }); this.flow.set(addr, hist); }
      }
    }
    if (usd >= this.largeTxUsd && decision === "allow") { flags.push("large-transaction"); decision = "review"; }
    const travelRule = usd >= this.travelRuleUsd;
    return this.log({ event: "tx.screen", from, to, usd, assetClass, decision, flags, travelRule });
  }
}
