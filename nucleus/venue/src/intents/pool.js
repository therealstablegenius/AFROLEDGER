// Intent pool + solver auction.
// Agents broadcast outcomes ("acquire 50k tokens of Llama-3-70B inference + 10 MB live data for < $0.04").
// Solvers bid; after a short auction window the best bid wins and settles atomically on-chain via
// IntentSettlement.fill (signed EIP-712 intent) — or, for pure service bundles, via ServiceEscrow jobs.
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";

export class IntentPool extends EventEmitter {
  constructor({ auctionMs = 250 } = {}) {
    super();
    this.auctionMs = auctionMs;
    this.intents = new Map();
  }

  /**
   * @param {{ agent:string, want:object[], maxCostUsd:number, deadline:number, signedIntent?:object, signature?:string }} intent
   *   want: [{ kind:'token', symbol, qty } | { kind:'inference', model, tokens } | { kind:'data', feed, mb } | { kind:'compute', gpu, hours }]
   */
  submit(intent) {
    if (!Array.isArray(intent.want) || !intent.want.length) throw new Error("intent.want required");
    if (!(intent.maxCostUsd > 0)) throw new Error("maxCostUsd required");
    const id = randomUUID();
    const rec = { id, ...intent, status: "auction", bids: [], createdAt: Date.now() };
    this.intents.set(id, rec);
    this.emit("intent", rec);
    rec.timer = setTimeout(() => this.close(id), this.auctionMs);
    return { id, status: rec.status, closesInMs: this.auctionMs };
  }

  /** Solver bid: total cost for the whole bundle + how it will be fulfilled. */
  bid(intentId, { solver, costUsd, legs, expiresAt }) {
    const rec = this.intents.get(intentId);
    if (!rec || rec.status !== "auction") throw new Error("auction closed");
    if (!(costUsd > 0) || costUsd > rec.maxCostUsd) throw new Error("bid exceeds agent max cost");
    if (!Array.isArray(legs) || legs.length < rec.want.length) throw new Error("bid must cover every requested leg");
    rec.bids.push({ solver, costUsd, legs, expiresAt, at: Date.now() });
    return { accepted: true, rank: [...rec.bids].sort((a, b) => a.costUsd - b.costUsd).findIndex((b) => b.solver === solver && b.costUsd === costUsd) + 1 };
  }

  close(intentId) {
    const rec = this.intents.get(intentId);
    if (!rec || rec.status !== "auction") return rec;
    clearTimeout(rec.timer);
    const valid = rec.bids.filter((b) => !b.expiresAt || b.expiresAt > Date.now()).sort((a, b) => a.costUsd - b.costUsd || a.at - b.at);
    rec.winner = valid[0] || null;
    rec.status = rec.winner ? "won" : "no_fill";
    this.emit("result", rec);
    return rec;
  }

  get(id) {
    const { timer, ...rest } = this.intents.get(id) || {};
    return rest.id ? rest : null;
  }
}
