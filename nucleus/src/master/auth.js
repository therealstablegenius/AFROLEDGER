// Wallet-signature identity for deed-board actions (phase 5).
//
// Every deed-board mutation — post, claim, submit, release, cancel,
// verify, reject, record-reward — is authorized by an EIP-712 signature
// from the actor's own wallet over a structured payload binding:
//
//   instance    which marketplace deployment this authorization is for
//   action      what is being authorized ("claim", "verify", ...)
//   deedId      which deed (0 when posting a new one)
//   actor       the signing wallet; the server executes as this address
//   detailsHash sha256 of the canonical action details (title, evidence
//               note, reason, ...), so a signature cannot be re-attached
//               to a different request body
//   nonce       server-issued, single-use (replay is refused)
//   expiry      short-lived (minutes); stale signatures are refused
//
// EIP-712 typed data was chosen over EIP-191 personal-sign because the
// wallet shows the member structured, readable fields ("action: claim,
// deedId: 7") instead of an opaque string, and because the field binding
// is unambiguous. The domain deliberately carries no chainId and no
// verifyingContract: this is an off-chain authorization, not a chain
// transaction. Signing is free, moves no koins, and works whatever
// network the wallet happens to be on. Cross-deployment replay is
// bounded by `instance`, the server-issued nonce, and the short expiry.
//
// No private key ever leaves the browser and no seed phrase is ever
// requested; the server only ever sees the public address and signature.
import crypto from "node:crypto";
import { ethers } from "ethers";

export const DEED_AUTH_DOMAIN = { name: "AFROLEDGER Marketplace", version: "1" };

export const DEED_AUTH_TYPES = {
  DeedAction: [
    { name: "instance", type: "string" },
    { name: "action", type: "string" },
    { name: "deedId", type: "uint256" },
    { name: "actor", type: "address" },
    { name: "detailsHash", type: "bytes32" },
    { name: "nonce", type: "uint256" },
    { name: "expiry", type: "uint256" },
  ],
};

export const DEED_ACTIONS = [
  "post",
  "claim",
  "submit",
  "release",
  "cancel",
  "verify",
  "reject",
  "record-reward",
  "appeal",
];

// The fields of each action that the signature binds. The server executes
// from exactly this whitelist, so anything outside it in the request body
// is ignored rather than smuggled past the signature. Clients must hash
// the same canonical details — the storefront mirrors this function.
export function deedDetails(action, body = {}) {
  const s = (v) => (v == null ? "" : String(v));
  switch (action) {
    case "post":
      return {
        title: s(body.title),
        description: s(body.description),
        orgName: s(body.orgName),
        category: s(body.category),
        rewardKoin: s(body.rewardKoin || "AFK"),
        // Normalized so 10, "10", and 10.0 hash identically on both sides.
        rewardAmount: String(Number(body.rewardAmount)),
        location: s(body.location),
        evidenceRequired: s(body.evidenceRequired),
        skill: s(body.skill),
        when: s(body.when),
        accessibility: s(body.accessibility),
        reviewerName: s(body.reviewerName),
      };
    case "claim":
      return { memberName: s(body.memberName) };
    case "submit":
      return { evidenceNote: s(body.evidenceNote) };
    case "reject":
    case "verify":
    case "appeal":
      return { reason: s(body.reason) };
    case "release":
    case "cancel":
    case "record-reward":
      return {};
    default:
      throw new Error(`unknown deed action "${action}"`);
  }
}

// Canonical JSON: sorted keys, no whitespace. The storefront implements
// the identical three lines; details are flat string maps by construction.
export function canonicalDetails(details) {
  const sorted = {};
  for (const k of Object.keys(details).sort()) sorted[k] = details[k];
  return JSON.stringify(sorted);
}

export function detailsHash(action, body) {
  return ethers.sha256(ethers.toUtf8Bytes(canonicalDetails(deedDetails(action, body))));
}

export class DeedAuthError extends Error {
  constructor(message, status = 401) {
    super(message);
    this.status = status;
  }
}

const lower = (a) => String(a || "").toLowerCase();

export class DeedAuth {
  // reviewers: wallet addresses authorized to verify/reject/record. In
  // signed mode an empty list means nobody can review — reviewers are
  // named people, configured by the operator (DEED_REVIEWERS), never
  // self-appointed. orgs: optional allowlist for posting organizations;
  // empty means any wallet may post (its identity is its wallet, and
  // release/cancel stay bound to it).
  constructor({
    instance = "afroledger-marketplace-local",
    ttlMs = 5 * 60_000,
    now = () => Date.now(),
    reviewers = [],
    orgs = [],
  } = {}) {
    this.instance = instance;
    this.ttlMs = ttlMs;
    this.now = now;
    this.reviewers = new Set(reviewers.map(lower));
    this.orgs = new Set(orgs.map(lower));
    this.challenges = new Map(); // `${actor}:${nonce}` -> {action, deedId, expiry, used}
  }

  // Issue a single-use nonce for one actor + action + deed. The client
  // signs the EIP-712 payload with this nonce and expiry; the server
  // refuses unknown, mismatched, expired, or already-used nonces.
  issueChallenge({ actor, action, deedId = 0 }) {
    if (!ethers.isAddress(actor || "")) throw new DeedAuthError("actor must be a wallet address (0x…)", 400);
    if (!DEED_ACTIONS.includes(action)) throw new DeedAuthError(`unknown deed action "${action}"`, 400);
    const id = Number(deedId) || 0;
    if (action === "post" && id !== 0) throw new DeedAuthError("posting a deed uses deedId 0", 400);
    if (action !== "post" && !(id > 0)) throw new DeedAuthError("deedId required for this action", 400);
    this.#prune();
    const nonce = BigInt("0x" + crypto.randomBytes(16).toString("hex")).toString();
    const expiry = Math.floor((this.now() + this.ttlMs) / 1000);
    this.challenges.set(`${lower(actor)}:${nonce}`, { action, deedId: id, expiry, used: false });
    return {
      domain: DEED_AUTH_DOMAIN,
      types: DEED_AUTH_TYPES,
      instance: this.instance,
      action,
      deedId: id,
      actor: ethers.getAddress(actor),
      nonce,
      expiry,
      notice: "Sign to authorize this deed action. Signing is free and moves no koins.",
    };
  }

  // Verify a signed deed action and return the actor's checksummed
  // address — the identity the server executes as. Throws DeedAuthError
  // (401 signature/replay/expiry, 403 wrong role) on any failure. The
  // nonce is burned on successful verification, before execution, so a
  // captured payload can never be replayed even if execution then fails
  // on deed state.
  verify({ action, deedId = 0, body = {}, auth = {} }) {
    const { actor, nonce, expiry, signature } = auth || {};
    if (!ethers.isAddress(actor || "") || nonce == null || expiry == null || !signature) {
      throw new DeedAuthError("wallet signature required: auth {actor, nonce, expiry, signature}");
    }
    const id = Number(deedId) || 0;
    const key = `${lower(actor)}:${String(nonce)}`;
    const challenge = this.challenges.get(key);
    if (!challenge) {
      throw new DeedAuthError("unknown or expired signing challenge — request a fresh nonce and sign again");
    }
    if (challenge.used) throw new DeedAuthError("signature replay refused: this nonce was already used");
    if (challenge.action !== action || challenge.deedId !== id) {
      throw new DeedAuthError("signature was issued for a different action or deed");
    }
    if (Number(expiry) !== challenge.expiry) {
      throw new DeedAuthError("signature expiry does not match the issued challenge");
    }
    if (Math.floor(this.now() / 1000) > challenge.expiry) {
      throw new DeedAuthError("signature expired — request a fresh nonce and sign again");
    }
    const message = {
      instance: this.instance,
      action,
      deedId: id,
      actor: ethers.getAddress(actor),
      detailsHash: detailsHash(action, body),
      nonce: BigInt(nonce),
      expiry: BigInt(expiry),
    };
    let recovered;
    try {
      recovered = ethers.verifyTypedData(DEED_AUTH_DOMAIN, DEED_AUTH_TYPES, message, signature);
    } catch {
      throw new DeedAuthError("invalid wallet signature");
    }
    if (lower(recovered) !== lower(actor)) {
      throw new DeedAuthError("signature does not match the acting wallet");
    }
    challenge.used = true;
    return ethers.getAddress(actor);
  }

  // Role gates that sit on top of identity. The board's own guards
  // (claimer-only submit, org-only cancel, no self-verification, human
  // review before recording) still apply after these.
  requireReviewer(actor) {
    if (!this.reviewers.has(lower(actor))) {
      throw new DeedAuthError(
        this.reviewers.size
          ? "this wallet is not an authorized reviewer"
          : "no reviewers are configured (set DEED_REVIEWERS) — reviewer actions are refused until the operator names them",
        403,
      );
    }
  }

  requireOrg(actor) {
    if (this.orgs.size && !this.orgs.has(lower(actor))) {
      throw new DeedAuthError("this wallet is not an authorized posting organization", 403);
    }
  }

  #prune() {
    const nowSec = Math.floor(this.now() / 1000);
    for (const [k, c] of this.challenges) {
      // Keep used challenges until expiry so replay is named as replay,
      // not mistaken for an unknown nonce.
      if (c.expiry < nowSec - 60) this.challenges.delete(k);
    }
  }
}
