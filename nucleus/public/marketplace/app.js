import * as ethers from "./vendor/ethers.min.js";

const C = window.AFROLEDGER;
const $ = (s) => document.querySelector(s);
const api = (p, o) => fetch(C.api + p, o).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j; });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------------- tabs
$("#nav").addEventListener("click", (e) => {
  const t = e.target.dataset.tab; if (!t) return;
  document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  document.querySelectorAll("section").forEach((s) => s.classList.toggle("on", s.id === t));
});

// ---------------- genesis mode + test-token honesty
// In genesis mode the Exchange is gated in the API itself; the storefront
// mirrors that: banner up front, no trades, no on-chain buys from here.
let genesis = true;
const TEST_KOIN_LABEL = "test koins · no monetary value";
async function loadGenesis() {
  try {
    const info = await api("/v1/genesis");
    genesis = Boolean(info.genesis);
    if (genesis) {
      const banner = $("#genesis-banner");
      banner.textContent = info.banner;
      banner.classList.add("on");
      $("#exchange-gated").style.display = "block";
      $("#sim").disabled = true;
      $("#place").disabled = true;
      $("#ticket").textContent = "Exchange gated in genesis mode — no trades during the rehearsal.";
    }
    return info;
  } catch { return null; }
}

// ---------------- dual pricing (dollars + test koins)
const displayRate = () => (C.displayRate && C.displayRate.koinsPerUsd) || 1;
async function dualPriceDisplay(usdCents, koin = "AFK") {
  const p = await api(`/v1/price?usdCents=${Math.round(usdCents)}&koin=${koin}&koinsPerUsd=${displayRate()}`);
  return p.display;
}
$("#dual-check").onclick = async () => {
  try {
    const cents = Math.round(Number($("#dual-usd").value) * 100);
    const p = await api(`/v1/price?usdCents=${cents}&koin=${$("#dual-koin").value}&koinsPerUsd=${displayRate()}`);
    $("#dual-out").innerHTML = `<b>${esc(p.display)}</b> <span class="honesty">(${TEST_KOIN_LABEL}; operator display rate, not a market price)</span>`;
  } catch (e) { $("#dual-out").textContent = e.message; }
};

// ---------------- deed board
// Identity (phase 5): deed actions are authorized by an EIP-712 wallet
// signature over the action, deed, actor, a hash of the action details, a
// server-issued single-use nonce, and a short expiry. Signing happens in
// the member's own wallet, in this browser — no private key ever leaves
// it, and no seed phrase is ever requested. The operator API key remains
// only as a clearly labeled rehearsal/training path.
let deedCategory = "";
let deedSigner = null;
let deedAddress = null;
const deedKey = () => $("#deed-key").value.trim();
const rehearsalIdentity = () => $("#deed-rehearsal").checked;
function deedStatus(msg) { $("#deed-status").textContent = msg; }

async function loadDeedAuthMode() {
  try {
    const cfg = await api("/v1/deeds/auth/config");
    $("#deed-auth-mode").textContent = cfg.notice;
  } catch { /* older API: leave the line blank */ }
}
loadDeedAuthMode();

$("#deed-connect").onclick = async () => {
  try {
    if (!window.ethereum) return deedStatus("No wallet found in this browser. Install a wallet (e.g. Coinbase Wallet, MetaMask), then connect — never share your seed phrase with anyone.");
    const bp = new ethers.BrowserProvider(window.ethereum);
    await bp.send("eth_requestAccounts", []);
    deedSigner = await bp.getSigner();
    deedAddress = await deedSigner.getAddress();
    $("#deed-wallet-label").textContent = `Connected: ${deedAddress.slice(0, 6)}…${deedAddress.slice(-4)}`;
    $("#deed-connect").textContent = "Wallet connected";
    deedStatus("Wallet connected. Deed actions will ask you to sign — signing is free and moves no koins.");
  } catch (e) { deedStatus(`Wallet connection refused: ${e.message}`); }
};

// Canonical action details — must match services/src/deeds/auth.js
// deedDetails() exactly, or the signature will not verify.
function deedDetails(action, body) {
  const s = (v) => (v == null ? "" : String(v));
  if (action === "post") return {
    title: s(body.title), description: s(body.description), orgName: s(body.orgName),
    category: s(body.category), rewardKoin: s(body.rewardKoin || "AFK"),
    rewardAmount: String(Number(body.rewardAmount)), location: s(body.location),
    evidenceRequired: s(body.evidenceRequired), skill: s(body.skill), when: s(body.when),
    accessibility: s(body.accessibility), reviewerName: s(body.reviewerName),
  };
  if (action === "claim") return { memberName: s(body.memberName) };
  if (action === "submit") return { evidenceNote: s(body.evidenceNote) };
  if (action === "reject" || action === "verify" || action === "appeal") return { reason: s(body.reason) };
  return {};
}
function deedDetailsHash(action, body) {
  const details = deedDetails(action, body);
  const sorted = {};
  for (const k of Object.keys(details).sort()) sorted[k] = details[k];
  return ethers.sha256(ethers.toUtf8Bytes(JSON.stringify(sorted)));
}
const SIGN_PROMPTS = {
  post: "Sign to post this deed",
  claim: "Sign to claim this deed",
  submit: "Sign to submit this deed for review",
  release: "Sign to release this deed",
  cancel: "Sign to cancel this deed",
  verify: "Sign to verify this deed (reviewer)",
  reject: "Sign to reject this deed (reviewer)",
  "record-reward": "Sign to record this reward (reviewer)",
  appeal: "Sign to appeal this decision",
};
async function deedCall(action, deedId, path, body) {
  if (rehearsalIdentity()) {
    return api(path, {
      method: "POST",
      headers: { "content-type": "application/json", "X-API-KEY": deedKey() },
      body: JSON.stringify(body || {}),
    });
  }
  if (!deedSigner) await $("#deed-connect").onclick();
  if (!deedSigner) throw new Error("connect your wallet first — deed actions are signed by your wallet");
  const challenge = await api("/v1/deeds/auth/challenge", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ actor: deedAddress, action, deedId: deedId || 0 }),
  });
  deedStatus(`${SIGN_PROMPTS[action]} — signing is free and moves no koins.`);
  const signature = await deedSigner.signTypedData(challenge.domain, challenge.types, {
    instance: challenge.instance,
    action,
    deedId: challenge.deedId,
    actor: deedAddress,
    detailsHash: deedDetailsHash(action, body),
    nonce: BigInt(challenge.nonce),
    expiry: BigInt(challenge.expiry),
  });
  return api(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...(body || {}),
      auth: { actor: deedAddress, nonce: challenge.nonce, expiry: challenge.expiry, signature },
    }),
  });
}

// Plain-language ledger status for a recorded reward (phase 4): the
// salted evidence root is on the local ledger, recorded with its commit
// still pending, or revoked. Test koins either way — no monetary value.
function ledgerLine(d) {
  if (d.rootStatus === "committed") {
    return `<p class="ledger ledger-committed">✓ Recorded on the local ledger${d.decisionId ? ` · decision ${esc(d.decisionId.slice(0, 10))}…` : ""}</p>`;
  }
  if (d.rootStatus === "pending") {
    return `<p class="ledger ledger-pending">Recorded — ledger commit pending. Your reward is recorded either way; the ledger entry follows.</p>`;
  }
  if (d.rootStatus === "revoked") {
    return `<p class="ledger ledger-revoked">Ledger record revoked by a reviewer — this reward no longer stands.</p>`;
  }
  return "";
}

async function loadDeeds() {
  const list = $("#deed-list");
  try {
    const q = new URLSearchParams();
    if (deedCategory) q.set("category", deedCategory);
    for (const [k, id] of [["place", "#find-place"], ["skill", "#find-skill"], ["when", "#find-when"], ["accessibility", "#find-access"]]) { const v = $(id).value.trim(); if (v) q.set(k, v); }
    const deeds = await api("/v1/deeds" + (q.toString() ? "?" + q : ""));
    if (!deeds.length) {
      list.innerHTML = `<div class="card muted">No deeds match yet.</div>`;
      return;
    }
    list.innerHTML = "";
    for (const d of deeds) {
      const el = document.createElement("div");
      el.className = "card";
      const actions = [];
      if (d.state === "open") actions.push(`<button class="btn primary" data-act="claim">Claim this deed</button>`);
      if (d.state === "claimed") actions.push(`<button class="btn primary" data-act="submit">Submit for review</button>`, `<button class="btn" data-act="release">Release</button>`);
      if (d.state === "rejected" && !d.appealed) actions.push(`<button class="btn" data-act="appeal">Appeal (member)</button>`);
      if (d.state === "submitted" || d.state === "appealed") actions.push(`<button class="btn" data-act="verify">Verify (reviewer)</button>`, `<button class="btn" data-act="reject">Reject (reviewer)</button>`);
      if (d.state === "verified") actions.push(`<button class="btn primary" data-act="record-reward">Record reward (reviewer)</button>`);
      if (d.state === "open" || d.state === "claimed") actions.push(`<button class="btn" data-act="cancel">Cancel (organization)</button>`);
      el.innerHTML = `
        <h3>${esc(d.title)}</h3>
        <span class="pill">${esc(d.category)}</span><span class="pill state-${esc(d.state)}">${esc(d.state)}</span>
        ${d.description ? `<p class="muted">${esc(d.description)}</p>` : ""}
        ${d.orgName ? `<p class="muted"><b>Organization:</b> ${esc(d.orgName)}</p>` : ""}
        ${d.evidenceRequired ? `<p class="muted"><b>Evidence required:</b> ${esc(d.evidenceRequired)}</p>` : ""}
        ${d.reviewerName ? `<p class="muted"><b>Reviewer:</b> ${esc(d.reviewerName)}</p>` : ""}
        ${d.location ? `<p class="muted"><b>Place:</b> ${esc(d.location)}</p>` : ""}
        ${d.skill ? `<p class="muted"><b>Skill:</b> ${esc(d.skill)}</p>` : ""}
        ${d.when ? `<p class="muted"><b>Time:</b> ${esc(d.when)}</p>` : ""}
        ${d.accessibility ? `<p class="muted"><b>Accessibility:</b> ${esc(d.accessibility)}</p>` : ""}
        ${d.decisionReason ? `<p class="muted"><b>Reviewer's reasons:</b> ${esc(d.decisionReason)}</p>` : ""}
        ${d.state === "appealed" ? `<p class="honesty">Appeal filed. A different reviewer will decide; that decision is final.</p>` : ""}
        ${d.state === "rejected" && !d.appealed ? `<p class="honesty">You can appeal this decision once. A different reviewer hears it.</p>` : ""}
        <p><span class="reward">${esc(d.rewardAmount)} ${esc(d.rewardKoin)}</span> <span class="honesty">${TEST_KOIN_LABEL}</span></p>
        ${d.memberWallet ? `<p class="muted">Member: ${esc(d.memberWallet.slice(0, 6))}…${esc(d.memberWallet.slice(-4))}</p>` : ""}
        ${d.saltedRoot ? `<p class="muted">Evidence root: ${esc(d.saltedRoot.slice(0, 14))}…</p>` : ""}
        ${ledgerLine(d)}
        <div class="actions">${actions.join("")}</div>`;
      el.querySelectorAll("[data-act]").forEach((btn) => {
        btn.onclick = () => deedAction(d.id, btn.dataset.act);
      });
      list.appendChild(el);
    }
  } catch (e) {
    list.innerHTML = `<div class="card muted">Deed board unreachable — ${esc(e.message)}</div>`;
  }
}

async function deedAction(id, act) {
  const walletAddr = $("#deed-wallet").value.trim(); // rehearsal identity only
  try {
    if (act === "claim") await deedCall(act, id, `/v1/deeds/${id}/claim`, { memberWallet: walletAddr, memberName: $("#deed-name").value.trim() });
    else if (act === "submit") await deedCall(act, id, `/v1/deeds/${id}/submit`, { memberWallet: walletAddr, evidenceNote: $("#deed-evidence").value.trim() });
    else if (act === "release") await deedCall(act, id, `/v1/deeds/${id}/release`, { actor: walletAddr });
    else if (act === "cancel") await deedCall(act, id, `/v1/deeds/${id}/cancel`, {});
    else if (act === "verify") { const reason = prompt("Reasons for approving (shown to the member):", "Evidence matches what the posting required."); if (reason === null) return; await deedCall(act, id, `/v1/deeds/${id}/verify`, { reason }); }
    else if (act === "reject") { const reason = prompt("Reasons for this decision (required, shown to the member):"); if (!reason) return deedStatus("A rejection needs reasons."); await deedCall(act, id, `/v1/deeds/${id}/reject`, { reason }); }
    else if (act === "appeal") { const reason = prompt("Why should this decision be reconsidered? A different reviewer will decide."); if (!reason) return; await deedCall(act, id, `/v1/deeds/${id}/appeal`, { reason }); }
    else if (act === "record-reward") {
      const r = await deedCall(act, id, `/v1/deeds/${id}/record-reward`, {});
      const ledger = r.rootStatus === "committed"
        ? "Recorded on the local ledger."
        : "Recorded — ledger commit pending; the ledger entry follows.";
      deedStatus(`Reward recorded: ${r.amount} ${r.koin} test koins (no monetary value). ${ledger} Evidence root ${r.saltedRoot.slice(0, 14)}…`);
    }
    if (act !== "record-reward") deedStatus(`Deed #${id}: ${act} done.`);
    await loadDeeds();
  } catch (e) {
    deedStatus(`Deed #${id} ${act} refused: ${e.message}`);
  }
}

$("#deed-filters").addEventListener("click", (e) => {
  const cat = e.target.dataset.category;
  if (cat === undefined) return;
  deedCategory = cat;
  document.querySelectorAll("#deed-filters button").forEach((b) => b.classList.toggle("on", b.dataset.category === cat));
  loadDeeds();
});

$("#find-go").onclick = () => loadDeeds();
if (location.hash === "#deeds") { /* deed board is the default tab */ }
for (const t of ["shop", "creators", "nearby", "exchange", "ai", "agents", "reserves"]) if (location.hash === "#" + t) document.querySelector(`nav button[data-tab="${t}"]`)?.click();

$("#post-deed").onclick = async () => {
  try {
    const d = await deedCall("post", 0, "/v1/deeds", {
      title: $("#post-title").value.trim(),
      description: $("#post-description").value.trim(),
      orgName: $("#post-org").value.trim(),
      category: $("#post-category").value,
      rewardKoin: $("#post-koin").value,
      rewardAmount: Number($("#post-amount").value),
      location: $("#post-location").value.trim(),
      evidenceRequired: $("#post-evidence").value.trim(),
      reviewerName: $("#post-reviewer").value.trim(),
      skill: $("#post-skill").value.trim(),
      when: $("#post-when").value.trim(),
      accessibility: $("#post-access").value.trim(),
    });
    deedStatus(`Deed #${d.id} posted (${d.rewardAmount} ${d.rewardKoin} test koins, no monetary value).`);
    await loadDeeds();
  } catch (e) { deedStatus(`Post refused: ${e.message}`); }
};

// ---------------- beacons nearby ("koins accepted here")
const sightings = [];
function renderSightings() {
  $("#sight-list").textContent = sightings.length
    ? "Sightings: " + sightings.map((s) => `${s.beaconId} @ ${s.rssi} dBm`).join(" · ")
    : "";
}
$("#sight-add").onclick = () => {
  const beaconId = $("#sight-beacon").value.trim();
  if (!beaconId) return;
  sightings.push({ beaconId, rssi: Number($("#sight-rssi").value) });
  renderSightings();
};
$("#sight-check").onclick = async () => {
  const list = $("#nearby-list");
  try {
    const near = await api("/v1/beacons/nearby", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ sightings }),
    });
    list.innerHTML = near.length ? near.map((n) => `
      <div class="card"><h3>${esc(n.name)}</h3>
      <span class="pill listed">koins accepted here</span><span class="pill">${esc(n.proximity)}</span>
      ${(n.categories || []).map((c) => `<span class="pill">${esc(c)}</span>`).join("")}
      <p class="muted">Accepts ${(n.acceptsKoins || []).map(esc).join(" · ")} <span class="honesty">(${TEST_KOIN_LABEL})</span></p></div>`).join("")
      : `<div class="card muted">No verified acceptors near those sightings.</div>`;
  } catch (e) { list.innerHTML = `<div class="card muted">${esc(e.message)}</div>`; }
};

async function loadAcceptors() {
  const list = $("#acceptor-list");
  try {
    const acceptors = await api("/v1/acceptors?verifiedOnly=1");
    list.innerHTML = acceptors.length ? acceptors.map((a) => `
      <div class="card"><h3>${esc(a.name)}</h3>
      <span class="pill listed">verified acceptor</span>
      ${(a.categories || []).map((c) => `<span class="pill">${esc(c)}</span>`).join("")}
      <p class="muted">Accepts ${(a.acceptsKoins || []).map(esc).join(" · ")} <span class="honesty">(${TEST_KOIN_LABEL})</span></p></div>`).join("")
      : `<div class="card muted">No verified acceptors registered yet.</div>`;
  } catch (e) { list.innerHTML = `<div class="card muted">Acceptors unreachable — ${esc(e.message)}</div>`; }
}

// ---------------- wallet + on-chain listings
let signer = null;
const MARKET_ABI = [
  "event Listed(uint256 indexed listingId, address indexed seller, uint8 kind, address paymentToken, uint256 unitPrice, uint256 quantity)",
  "function listings(uint256) view returns (address seller, uint8 kind, address paymentToken, uint256 unitPrice, uint256 quantity, address assetContract, uint256 tokenId, bytes32 assetClass, string metadataURI, bool active)",
  "function buy(uint256 listingId, uint256 quantity, uint256 maxTotal) returns (uint256)",
];
const ERC20_ABI = ["function approve(address,uint256) returns (bool)", "function allowance(address,address) view returns (uint256)"];

$("#connect").onclick = async () => {
  if (!window.ethereum) return alert("Install a wallet (e.g. Coinbase Wallet, MetaMask) to buy on-chain.");
  const bp = new ethers.BrowserProvider(window.ethereum);
  await bp.send("eth_requestAccounts", []);
  try { await bp.send("wallet_switchEthereumChain", [{ chainId: "0x" + C.chainId.toString(16) }]); } catch {}
  signer = await bp.getSigner();
  $("#connect").textContent = (await signer.getAddress()).slice(0, 6) + "…" + (await signer.getAddress()).slice(-4);
};

function ipfs(u) { return u?.startsWith("ipfs://") ? "https://ipfs.io/ipfs/" + u.slice(7) : u; }

async function loadListings() {
  const goods = $("#goods"), nfts = $("#nfts");
  if (!C.contracts.AfroMarket) {
    const res = await fetch('/api/listings');
    if (!res.ok) throw new Error('The Nucleus listings are unavailable.');
    const listings = await res.json();
    for (const [parent, digital] of [[goods,false], [nfts,true]]) {
      parent.replaceChildren();
      for (const listing of listings.filter(l => !['good','service'].includes(l.kind) === digital)) {
        const card = document.createElement('article');
        card.className = 'card';
        const name = document.createElement('h3');
        name.textContent = listing.title;
        const details = document.createElement('p');
        details.textContent = listing.description;
        card.append(name, details);
        parent.append(card);
      }
      const note = document.createElement('p');
      note.textContent = parent.children.length ? 'On-chain checkout is awaiting a connected marketplace contract.' : 'No approved listings in this section yet.';
      parent.append(note);
    }
    return;
  }
  const rp = new ethers.JsonRpcProvider(C.rpc);
  const m = new ethers.Contract(C.contracts.AfroMarket, MARKET_ABI, rp);
  const evs = await m.queryFilter(m.filters.Listed(), -50_000);
  goods.innerHTML = ""; nfts.innerHTML = "";
  for (const ev of evs.reverse()) {
    const id = ev.args.listingId;
    const l = await m.listings(id);
    if (!l.active) continue;
    let meta = {};
    try { meta = await (await fetch(ipfs(l.metadataURI))).json(); } catch {}
    const price = ethers.formatUnits(l.unitPrice, C.paymentToken.decimals);
    // Dual pricing: dollar-priced listings also show the test-koin amount.
    let dual = "";
    if (C.paymentToken.symbol === "USDC") {
      try { dual = await dualPriceDisplay(Math.round(Number(price) * 100), "AFK"); } catch {}
    }
    const el = document.createElement("div");
    el.className = "card";
    el.innerHTML = `${meta.image ? `<img src="${esc(ipfs(meta.image))}" alt="" style="width:100%;border-radius:8px;aspect-ratio:1;object-fit:cover">` : ""}
      <h3>${esc(meta.name || "Listing #" + id)}</h3><div class="muted">${esc(meta.description || "")}</div>
      <p><b>${esc(price)} ${esc(C.paymentToken.symbol)}</b> <span class="muted">· ${l.quantity} left</span></p>
      ${dual ? `<p class="muted">${esc(dual)} <span class="honesty">(${TEST_KOIN_LABEL}; operator display rate, not a market price)</span></p>` : ""}
      <button class="btn primary">${genesis ? "Practice buy (no transaction)" : "Buy"}</button>`;
    el.querySelector("button").onclick = () => buy(id, l.unitPrice);
    (Number(l.kind) === 0 ? goods : nfts).appendChild(el);
  }
  if (!goods.children.length) goods.innerHTML = `<div class="card muted">No active listings yet.</div>`;
  if (!nfts.children.length) nfts.innerHTML = `<div class="card muted">No active listings yet.</div>`;
}

async function buy(id, unitPrice) {
  // Genesis rehearsal: no real transactions can be sent from the storefront.
  if (genesis) return alert("Genesis rehearsal: purchases are practice only and no transaction is sent. Test koins have no monetary value.");
  if (!signer) await $("#connect").onclick();
  const m = new ethers.Contract(C.contracts.AfroMarket, MARKET_ABI, signer);
  const t = new ethers.Contract(C.paymentToken.address, ERC20_ABI, signer);
  const me = await signer.getAddress();
  if ((await t.allowance(me, C.contracts.AfroMarket)) < unitPrice) await (await t.approve(C.contracts.AfroMarket, unitPrice)).wait();
  const tx = await m.buy(id, 1, unitPrice);
  alert("Order submitted: " + C.explorer + "/tx/" + tx.hash);
}

// ---------------- AI economy catalog
async function loadCatalog() {
  const [verticals, assets] = await Promise.all([api("/v1/verticals"), api("/v1/assets")]);
  $("#verticals").innerHTML = verticals.map((v) => `
    <h2>${esc(v.name)}</h2><p class="muted" style="margin-top:-6px">${esc(v.role)}</p>
    <div class="grid">${assets.filter((a) => a.vertical === v.id).map((a) => `
      <div class="card"><h3>${esc(a.symbol)} <span class="muted">${esc(a.name)}</span></h3>
      <span class="pill ${esc(a.status)}">${esc(a.status)}</span><span class="pill">${esc(a.complianceClass)}</span>
      <p class="muted">${esc(a.use)}</p>${a.note ? `<p class="muted">⚠ ${esc(a.note)}</p>` : ""}</div>`).join("")}</div>`).join("");
}

// ---------------- exchange
let ws, cur;
async function loadMarkets() {
  const ms = await api("/v1/markets");
  $("#mkt").innerHTML = ms.map((m) => `<option>${esc(m.symbol)}</option>`).join("");
  $("#mkt").onchange = () => subscribe($("#mkt").value);
  subscribe(ms[0].symbol);
}
function renderBook(b) {
  const n = Math.max(b.bids.length, b.asks.length, 0), rows = [];
  for (let i = 0; i < Math.min(n, 12); i++) {
    const bd = b.bids[i] || ["", ""], ak = b.asks[i] || ["", ""];
    rows.push(`<tr><td>${bd[1]}</td><td class="bid">${bd[0]}</td><td class="ask">${ak[0]}</td><td>${ak[1]}</td></tr>`);
  }
  $("#book").innerHTML = rows.join("") || `<tr><td colspan="4" class="muted">empty book</td></tr>`;
  $("#mid").textContent = b.mid != null ? `mid ${b.mid}` : "";
}
function subscribe(sym) {
  cur = sym; $("#tape").innerHTML = "";
  if (ws) ws.close();
  ws = new WebSocket(C.api.replace(/^http/, "ws") + "/ws");
  ws.onopen = () => { ws.send(JSON.stringify({ op: "subscribe", channel: "book", symbol: sym })); ws.send(JSON.stringify({ op: "subscribe", channel: "trades", symbol: sym })); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.channel === "book") renderBook(m.data);
    if (m.channel === "trades") {
      const d = document.createElement("div");
      d.innerHTML = `<span class="${m.data.takerSide === "buy" ? "bid" : "ask"}">${m.data.takerSide}</span><span>${m.data.qty}</span><span>${m.data.price}</span><span class="muted">${new Date(m.data.ts).toLocaleTimeString()}</span>`;
      $("#tape").prepend(d);
    }
  };
}
$("#sim").onclick = async () => {
  try { $("#ticket").textContent = JSON.stringify(await api(`/v1/simulate?symbol=${cur}&side=${$("#side").value}&qty=${$("#qty").value}`), null, 2); }
  catch (e) { $("#ticket").textContent = e.message; }
};
$("#place").onclick = async () => {
  try {
    const r = await api("/v1/orders", { method: "POST", headers: { "content-type": "application/json", "X-API-KEY": $("#apikey").value },
      body: JSON.stringify({ symbol: cur, side: $("#side").value, type: "market", qty: Number($("#qty").value) }) });
    $("#ticket").textContent = JSON.stringify(r, null, 2);
  } catch (e) { $("#ticket").textContent = e.message; }
};

// ---------------- reserves
if ($("#porcheck")) $("#porcheck").onclick = async () => {
  try {
    const p = await api("/v1/por/proof/" + $("#poraddr").value.trim());
    $("#porout").textContent = `Included ✓\nbalance: ${ethers.formatUnits(p.balance, C.paymentToken.decimals)} ${C.paymentToken.symbol}\nroot: ${p.root}\nproof (${p.proof.length} hashes) — verify on-chain with ProofOfReserves.verifyInclusion`;
  } catch (e) { $("#porout").textContent = e.message; }
};

if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
// Genesis state first: it decides whether the Exchange loads at all.
loadGenesis().then(() => {
  if (!genesis) loadMarkets().catch(() => {});
});
loadCatalog().catch((e) => ($("#verticals").innerHTML = `<div class="card muted">Venue API unreachable at ${esc(C.api)} — ${esc(e.message)}</div>`));
loadDeeds();
loadAcceptors();
loadListings().catch((e) => ($("#goods").innerHTML = `<div class="card muted">${esc(e.message)}</div>`));
