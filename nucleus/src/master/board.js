// Deed board: the earning side of the AFROLEDGER marketplace.
//
// Organizations post deed opportunities in the four genesis categories,
// members claim and complete them, and a human reviewer verifies the work.
// Only after human verification can an earning be recorded — the state
// machine enforces that order, there is no path from "submitted" to a
// recorded reward that skips review, and a member can never verify their
// own deed.
//
// Privacy follows the AFROLEDGER local-pilot pattern: names, evidence notes
// and salts stay in the off-chain record; the only thing that goes on-chain
// (local chain only, phase 3 — see deeds/chain.js) is the salted evidence
// root under its decisionId. Public views never expose names, evidence
// notes, or salts. Members are identified publicly by wallet only.
//
// Earnings recorded here are test-token practice koins (AFK/GDK test
// tokens). They have no monetary value, are not redeemable, and are not a
// promise of any live amount.
import crypto from "node:crypto";

export const DEED_CATEGORIES = [
  "archive-preservation",
  "youth-mentoring",
  "elder-support",
  "neighborhood-service",
];

export const REWARD_KOINS = ["AFK", "GDK"];

// Ledger status of a recorded reward, in the terms the storefront shows a
// genesis member: the salted root is committed to the local
// DeedEvidenceRegistry ("committed"), recorded off-chain with the commit
// still to come via deed-replay ("pending"), or revoked ("revoked").
// Null when no reward has been recorded yet.
export function rootStatusOf(reward) {
  if (!reward) return null;
  if (reward.revoked) return "revoked";
  return reward.decisionId ? "committed" : "pending";
}

// open -> claimed -> submitted -> verified -> reward-recorded
//                             \-> rejected (terminal, no reward)
//                             rejected -> appealed (member, once) -> verified | rejected (a different reviewer, final)
// open|claimed -> cancelled (by the posting organization)
//
// Blueprint (page 04): each posting names the organization, the need, the evidence required and the
// reviewer; decisions come with reasons; appeals have a named path.
export const DEED_STATES = [
  "open",
  "claimed",
  "submitted",
  "verified",
  "reward-recorded",
  "rejected",
  "appealed",
  "cancelled",
];

const cap = (v, n) => String(v ?? "").slice(0, n);

const WALLET_RE = /^0x[0-9a-fA-F]{40}$/;

// Identity comparison: wallet addresses compare case-insensitively (a
// checksummed signer and a lowercase stored address are the same person);
// non-wallet rehearsal ids compare exactly.
function sameActor(a, b) {
  if (a == null || b == null) return false;
  if (WALLET_RE.test(a) && WALLET_RE.test(b)) return a.toLowerCase() === b.toLowerCase();
  return a === b;
}

function saltedRoot(salt, record) {
  const canonical = JSON.stringify({
    deedId: record.deedId,
    memberWallet: record.memberWallet.toLowerCase(),
    category: record.category,
    koin: record.koin,
    amount: record.amount,
    verifiedAt: record.verifiedAt,
  });
  return "0x" + crypto.createHash("sha256").update(salt + canonical).digest("hex");
}

export class DeedBoard {
  // onChange, when provided, is called with serialize() after every
  // mutation so the caller can persist the board (see store/jsonStore.js).
  // The serialized form is the PRIVATE off-chain record — names, evidence
  // notes, and salts included — and must be stored owner-only, never served.
  constructor({ now = () => Date.now(), onChange = null } = {}) {
    this.now = now;
    this.onChange = onChange;
    this.deeds = new Map(); // id -> private record (names/salt/evidence live here only)
    this.rewards = new Map(); // deedId -> recorded earning
    this.audit = []; // { at, deedId, action, actor }
    this.nextId = 1;
  }

  serialize() {
    return {
      version: 1,
      nextId: this.nextId,
      deeds: [...this.deeds.values()],
      rewards: [...this.rewards.values()],
      audit: this.audit,
    };
  }

  // Rebuild a board from serialize() output (restart recovery). Guards live
  // in the state machine, not the storage, so a restored board enforces
  // human review exactly like a fresh one.
  static restore(doc, opts = {}) {
    if (!doc || doc.version !== 1) throw new Error("unsupported deed-board state document");
    const board = new DeedBoard(opts);
    for (const deed of doc.deeds || []) board.deeds.set(Number(deed.id), deed);
    for (const reward of doc.rewards || []) board.rewards.set(Number(reward.deedId), reward);
    board.audit = doc.audit || [];
    const maxId = Math.max(0, ...board.deeds.keys());
    board.nextId = Math.max(Number(doc.nextId) || 1, maxId + 1);
    return board;
  }

  #log(deedId, action, actor) {
    this.audit.push({ at: this.now(), deedId, action, actor });
    // Every mutation logs after applying, so this is the single persistence
    // hook: state on disk always matches state in memory.
    if (this.onChange) this.onChange(this.serialize());
  }

  #get(id) {
    const deed = this.deeds.get(Number(id));
    if (!deed) throw new Error(`unknown deed ${id}`);
    return deed;
  }

  #requireState(deed, states, action) {
    if (!states.includes(deed.state)) {
      throw new Error(`cannot ${action} a deed in state "${deed.state}" (needs ${states.join(" or ")})`);
    }
  }

  postDeed({ orgId, orgName = "", title, description = "", category, rewardKoin = "AFK", rewardAmount, location = "", evidenceRequired = "", skill = "", when = "", accessibility = "", reviewerName = "" }) {
    if (!orgId) throw new Error("orgId required");
    if (!title) throw new Error("title required");
    if (!String(orgName).trim()) throw new Error("organization name required: each posting names the organization");
    if (!String(evidenceRequired).trim()) throw new Error("evidence required: say what proof the reviewer needs");
    if (!DEED_CATEGORIES.includes(category)) {
      throw new Error(`category must be one of ${DEED_CATEGORIES.join(", ")}`);
    }
    if (!REWARD_KOINS.includes(rewardKoin)) throw new Error(`rewardKoin must be one of ${REWARD_KOINS.join(", ")}`);
    if (!(Number(rewardAmount) > 0)) throw new Error("rewardAmount must be positive (test-token practice koins)");

    const deed = {
      id: this.nextId++,
      orgId,
      orgName: cap(orgName, 120), // public: each posting names the organization
      evidenceRequired: cap(evidenceRequired, 500),
      skill: cap(skill, 120),
      when: cap(when, 120),
      accessibility: cap(accessibility, 200),
      reviewerName: cap(reviewerName, 120),
      title,
      description,
      category,
      location,
      rewardKoin,
      rewardAmount: Number(rewardAmount),
      state: "open",
      memberWallet: null,
      memberName: "", // private
      evidenceNote: "", // private
      reviewerId: null,
      rejectReason: "",
      decisionReason: "",
      appealReason: "",
      appealedAt: null,
      firstReviewerId: null,
      salt: null, // private, generated when the reward is recorded
      createdAt: this.now(),
      claimedAt: null,
      submittedAt: null,
      verifiedAt: null,
    };
    this.deeds.set(deed.id, deed);
    this.#log(deed.id, "posted", orgId);
    return this.publicDeed(deed);
  }

  claim(id, { memberWallet, memberName = "" }) {
    const deed = this.#get(id);
    this.#requireState(deed, ["open"], "claim");
    if (!WALLET_RE.test(memberWallet || "")) throw new Error("memberWallet must be a 0x address");
    deed.state = "claimed";
    deed.memberWallet = memberWallet;
    deed.memberName = memberName;
    deed.claimedAt = this.now();
    this.#log(deed.id, "claimed", memberWallet);
    return this.publicDeed(deed);
  }

  release(id, { actor }) {
    const deed = this.#get(id);
    this.#requireState(deed, ["claimed"], "release");
    if (!sameActor(actor, deed.memberWallet) && !sameActor(actor, deed.orgId)) {
      throw new Error("only the claiming member or the posting organization can release a deed");
    }
    deed.state = "open";
    deed.memberWallet = null;
    deed.memberName = "";
    deed.claimedAt = null;
    this.#log(deed.id, "released", actor);
    return this.publicDeed(deed);
  }

  submit(id, { memberWallet, evidenceNote = "" }) {
    const deed = this.#get(id);
    this.#requireState(deed, ["claimed"], "submit");
    if (!sameActor(memberWallet, deed.memberWallet)) throw new Error("only the claiming member can submit this deed");
    deed.state = "submitted";
    deed.evidenceNote = evidenceNote;
    deed.submittedAt = this.now();
    this.#log(deed.id, "submitted", memberWallet);
    return this.publicDeed(deed);
  }

  // Human review. The reviewer must be a person other than the member who
  // did the deed — self-verification is refused.
  verify(id, { reviewerId, reason = "" }) {
    const deed = this.#get(id);
    this.#requireState(deed, ["submitted", "appealed"], "verify");
    if (!reviewerId) throw new Error("reviewerId required: a human reviewer must verify the deed");
    if (sameActor(reviewerId, deed.memberWallet)) throw new Error("a member cannot verify their own deed");
    if (deed.state === "appealed" && sameActor(reviewerId, deed.firstReviewerId)) throw new Error("an appeal is heard by a different reviewer");
    deed.decisionReason = cap(reason, 500);
    deed.state = "verified";
    deed.reviewerId = reviewerId;
    deed.verifiedAt = this.now();
    this.#log(deed.id, "verified", reviewerId);
    return this.publicDeed(deed);
  }

  reject(id, { reviewerId, reason = "" }) {
    const deed = this.#get(id);
    this.#requireState(deed, ["submitted", "appealed"], "reject");
    if (!reviewerId) throw new Error("reviewerId required: a human reviewer must decide the deed");
    if (sameActor(reviewerId, deed.memberWallet)) throw new Error("a member cannot review their own deed");
    if (!String(reason).trim()) throw new Error("a reason is required: every decision comes with reasons");
    if (deed.state === "appealed" && sameActor(reviewerId, deed.firstReviewerId)) throw new Error("an appeal is heard by a different reviewer");
    if (deed.state === "appealed") deed.appealFinal = true;
    deed.state = "rejected";
    deed.decisionReason = cap(reason, 500);
    deed.reviewerId = reviewerId;
    deed.rejectReason = reason;
    this.#log(deed.id, "rejected", reviewerId);
    return this.publicDeed(deed);
  }

  // Named appeal path: the member may appeal a rejection once; a different reviewer decides, and that decision is final.
  appeal(id, { memberWallet, reason = "" }) {
    const deed = this.#get(id);
    this.#requireState(deed, ["rejected"], "appeal");
    if (!sameActor(memberWallet, deed.memberWallet)) throw new Error("only the member who did the deed can appeal");
    if (deed.appealFinal || deed.appealedAt) throw new Error("this deed has already been appealed; the appeal decision is final");
    if (!String(reason).trim()) throw new Error("say why the decision should be reconsidered");
    deed.firstReviewerId = deed.reviewerId;
    deed.appealReason = cap(reason, 500);
    deed.appealedAt = this.now();
    deed.state = "appealed";
    this.#log(deed.id, "appealed", memberWallet);
    return this.publicDeed(deed);
  }

  cancel(id, { orgId }) {
    const deed = this.#get(id);
    this.#requireState(deed, ["open", "claimed"], "cancel");
    if (!sameActor(orgId, deed.orgId)) throw new Error("only the posting organization can cancel a deed");
    deed.state = "cancelled";
    this.#log(deed.id, "cancelled", orgId);
    return this.publicDeed(deed);
  }

  // The gate the whole board exists for: an earning can be recorded only
  // for a deed a human reviewer has verified, and only once.
  recordReward(id, { recordedBy } = {}) {
    const deed = this.#get(id);
    if (deed.state === "reward-recorded") throw new Error("reward already recorded for this deed");
    if (deed.state !== "verified") {
      throw new Error(`human review required: no reward can be recorded for a deed in state "${deed.state}"`);
    }
    deed.salt = crypto.randomBytes(16).toString("hex");
    const reward = {
      deedId: deed.id,
      memberWallet: deed.memberWallet,
      category: deed.category,
      koin: deed.rewardKoin,
      amount: deed.rewardAmount,
      testToken: true,
      verifiedBy: deed.reviewerId,
      verifiedAt: deed.verifiedAt,
      recordedBy: recordedBy || deed.reviewerId,
      recordedAt: this.now(),
      saltedRoot: null, // filled below; the root is safe to publish, the salt is not
      // On-chain commit state (phase 3, see deeds/chain.js). decisionId and
      // commitTx are safe to publish; they identify the salted root only.
      // decisionId stays null until the root is committed to the local
      // DeedEvidenceRegistry — deed-replay commits any recorded reward
      // whose root is missing on-chain. `revoked` is the off-chain mirror
      // of an on-chain revocation: replay never re-commits a revoked root,
      // even after a chain wipe erased the on-chain revocation itself.
      decisionId: null,
      commitTx: null,
      committedAt: null,
      revoked: false,
      revokedAt: null,
    };
    reward.saltedRoot = saltedRoot(deed.salt, reward);
    deed.state = "reward-recorded";
    this.rewards.set(deed.id, reward);
    this.#log(deed.id, "reward-recorded", reward.recordedBy);
    return { ...reward, rootStatus: rootStatusOf(reward) };
  }

  // Attach the on-chain commit receipt for a recorded reward (phase 3).
  // Called by the chain layer after the salted root lands in the local
  // DeedEvidenceRegistry; persists through the same onChange hook as every
  // other mutation. A different decisionId for an already-committed reward
  // is a conflict to surface, never a silent overwrite — the previous ID
  // is kept in decisionIdHistory, mirroring the pilot roster.
  attachCommit(id, { decisionId, commitTx = null, committedAt = null } = {}) {
    const reward = this.rewards.get(Number(id));
    if (!reward) throw new Error(`no recorded reward for deed ${id}`);
    if (!/^0x[0-9a-fA-F]{64}$/.test(decisionId || "")) throw new Error("decisionId must be a bytes32 hex string");
    if (reward.decisionId && reward.decisionId.toLowerCase() !== decisionId.toLowerCase()) {
      (reward.decisionIdHistory ||= []).push(reward.decisionId);
    }
    reward.decisionId = decisionId;
    reward.commitTx = commitTx;
    reward.committedAt = committedAt ?? this.now();
    this.#log(reward.deedId, "root-committed", decisionId);
    return { ...reward, rootStatus: rootStatusOf(reward) };
  }

  // Mark a recorded reward revoked off-chain. The chain layer revokes
  // on-chain first (permanent there); this mirror is what stops deed-replay
  // from resurrecting the root after a wipe. Revocation is one-way.
  markRevoked(id, { revokedBy = null } = {}) {
    const reward = this.rewards.get(Number(id));
    if (!reward) throw new Error(`no recorded reward for deed ${id}`);
    if (!reward.revoked) {
      reward.revoked = true;
      reward.revokedAt = this.now();
      this.#log(reward.deedId, "reward-revoked", revokedBy || reward.decisionId || "unknown");
    }
    return { ...reward, rootStatus: rootStatusOf(reward) };
  }

  // Live reward records in original recording order — the input to
  // deed-replay. These are the board's own objects (mutations persist via
  // attachCommit/markRevoked); callers must not edit names/salts — rewards
  // carry neither. Only saltedRoot + decisionId ever leave for the chain.
  recordedRewards() {
    return [...this.rewards.values()].sort(
      (a, b) => (a.recordedAt - b.recordedAt) || (a.deedId - b.deedId),
    );
  }

  // Public view: no names, no evidence note, no salt — ever.
  publicDeed(deedOrId) {
    const deed = typeof deedOrId === "object" ? deedOrId : this.#get(deedOrId);
    const reward = this.rewards.get(deed.id);
    return {
      id: deed.id,
      orgId: deed.orgId,
      orgName: deed.orgName || "",
      title: deed.title,
      description: deed.description,
      category: deed.category,
      location: deed.location,
      evidenceRequired: deed.evidenceRequired || "",
      skill: deed.skill || "",
      when: deed.when || "",
      accessibility: deed.accessibility || "",
      reviewerName: deed.reviewerName || "",
      // Decision reasons are shown to the member; evidence notes and names never are.
      decisionReason: deed.decisionReason || deed.rejectReason || "",
      appealed: Boolean(deed.appealedAt),
      appealFinal: Boolean(deed.appealFinal),
      rewardKoin: deed.rewardKoin,
      rewardAmount: deed.rewardAmount,
      testToken: true,
      state: deed.state,
      memberWallet: deed.memberWallet,
      createdAt: deed.createdAt,
      claimedAt: deed.claimedAt,
      submittedAt: deed.submittedAt,
      verifiedAt: deed.verifiedAt,
      saltedRoot: reward ? reward.saltedRoot : null,
      // Safe to publish: identifies the salted root on the local registry.
      decisionId: reward ? reward.decisionId || null : null,
      rootRevoked: reward ? Boolean(reward.revoked) : false,
      // committed | pending | revoked | null — see rootStatusOf. The
      // storefront turns this into plain language for genesis members.
      rootStatus: rootStatusOf(reward),
    };
  }

  // Find a deed: search by place, skill, time and accessibility (blueprint page 04).
  listDeeds({ state, category, place, skill, when, accessibility, q } = {}) {
    const has = (v, needle) => !needle || String(v || "").toLowerCase().includes(String(needle).toLowerCase());
    return [...this.deeds.values()]
      .filter((d) => (!state || d.state === state) && (!category || d.category === category))
      .filter((d) => has(d.location, place) && has(d.skill, skill) && has(d.when, when) && has(d.accessibility, accessibility))
      .filter((d) => !q || [d.title, d.description, d.orgName, d.location, d.skill].some((v) => has(v, q)))
      .map((d) => this.publicDeed(d));
  }

  getReward(id) {
    const reward = this.rewards.get(Number(id));
    return reward ? { ...reward, rootStatus: rootStatusOf(reward) } : null;
  }

  listRewards({ memberWallet } = {}) {
    return [...this.rewards.values()]
      .filter((r) => !memberWallet || r.memberWallet.toLowerCase() === String(memberWallet).toLowerCase())
      .map((r) => ({ ...r, rootStatus: rootStatusOf(r) }));
  }
}
