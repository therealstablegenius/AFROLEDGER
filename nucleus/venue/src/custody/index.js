// Hybrid custody.
//  * Non-custodial: users/agents hold their own AgentAccount smart wallets (contracts/src/AgentAccount.sol).
//  * Qualified custody: institutional balances sit with a bankruptcy-remote qualified custodian using
//    MPC + HSMs. AFROLEDGER never builds its own MPC — it integrates a regulated provider through this interface.
// Every custodian adapter must implement the same surface so Proof of Reserves and settlement don't care which one is live.

/** @typedef {{ asset:string, network:string, address:string, balance:string }} CustodyBalance */

export class CustodianAdapter {
  constructor(name) { this.name = name; }
  /** @returns {Promise<CustodyBalance[]>} */
  async balances() { throw new Error(`${this.name}: balances() not configured`); }
  /** Create a withdrawal that goes through the custodian's policy engine (quorum approvals, allowlists). */
  async requestWithdrawal({ asset, network, to, amount, reference }) { throw new Error(`${this.name}: requestWithdrawal() not configured`); }
  /** Signed statement the custodian provides for PoR epochs (hash goes on-chain as auditReportHash). */
  async attestation() { throw new Error(`${this.name}: attestation() not configured`); }
}

/**
 * REST custodian template. Fill in endpoint paths/auth for the provider you contract with
 * (e.g. Fireblocks, BitGo, Anchorage Digital, Coinbase Prime). Keys live in an HSM / KMS, never in .env on a laptop.
 */
export class RestCustodian extends CustodianAdapter {
  constructor({ name, baseUrl, sign }) {
    super(name);
    this.baseUrl = baseUrl;
    this.sign = sign; // async (method, path, body) => headers — provider-specific request signing
  }
  async #call(method, path, body) {
    const headers = { "content-type": "application/json", ...(await this.sign(method, path, body)) };
    const r = await fetch(new URL(path, this.baseUrl), { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error(`${this.name} ${method} ${path}: ${r.status}`);
    return r.json();
  }
  async balances() { return this.#call("GET", "/v1/balances"); }
  async requestWithdrawal(w) { return this.#call("POST", "/v1/withdrawals", w); }
  async attestation() { return this.#call("GET", "/v1/attestation"); }
}

/** In-memory custodian for local development and tests only. */
export class DevCustodian extends CustodianAdapter {
  constructor(initial = []) { super("dev"); this.state = initial; this.withdrawals = []; }
  async balances() { return this.state; }
  async requestWithdrawal(w) { this.withdrawals.push({ ...w, status: "pending_approval" }); return { id: this.withdrawals.length, status: "pending_approval" }; }
  async attestation() { return { custodian: "dev", balances: this.state, signedAt: new Date().toISOString(), signature: null }; }
}
