// Agentic tax & audit engine: wallet history -> FIFO cost basis, realized gains (short/long term),
// income, real-time balance sheet, and an IRS Form 8949-style CSV.
// Output is a working paper for a CPA, not a filed return.

const LONG_TERM_MS = 365 * 86_400_000;

/**
 * Event shape: { ts: ISO|ms, type: 'buy'|'sell'|'income'|'expense'|'fee'|'transfer_in'|'transfer_out',
 *                asset, qty, priceUsd (per unit), feeUsd?, txHash?, memo? }
 *  - buy/sell: trades priced in USD
 *  - income: tokens received as payment (escrow payouts, royalties, x402 revenue) -> ordinary income at FMV, opens a lot
 *  - expense: tokens spent on services (x402 API calls, compute) -> disposal at FMV + deductible expense
 *  - transfer_in/out: moves between own wallets (no tax event; transfer_in without a lot uses priceUsd as basis)
 */
export function computeTax(events, { method = "FIFO", marks = {} } = {}) {
  if (!["FIFO", "LIFO", "HIFO"].includes(method)) throw new Error("method must be FIFO|LIFO|HIFO");
  const evs = events.map((e) => ({ ...e, t: new Date(e.ts).getTime(), qty: Number(e.qty), priceUsd: Number(e.priceUsd ?? 0), feeUsd: Number(e.feeUsd ?? 0) }))
    .sort((a, b) => a.t - b.t);
  const lots = new Map(); // asset -> [{qty, costPerUnit, t}]
  const disposals = [];
  let income = 0, expenses = 0, fees = 0;
  const getLots = (a) => (lots.has(a) ? lots.get(a) : (lots.set(a, []), lots.get(a)));

  function open(asset, qty, costPerUnit, t) { getLots(asset).push({ qty, costPerUnit, t }); }

  function dispose(e, proceedsPerUnit) {
    const book = getLots(e.asset);
    if (method === "LIFO") book.sort((a, b) => b.t - a.t);
    else if (method === "HIFO") book.sort((a, b) => b.costPerUnit - a.costPerUnit);
    else book.sort((a, b) => a.t - b.t);
    let left = e.qty;
    while (left > 1e-12) {
      const lot = book[0];
      if (!lot) throw new Error(`${e.asset}: disposing ${e.qty} at ${new Date(e.t).toISOString()} exceeds holdings (missing history?)`);
      const q = Math.min(left, lot.qty);
      const feeShare = e.feeUsd * (q / e.qty);
      const proceeds = q * proceedsPerUnit - feeShare;
      const basis = q * lot.costPerUnit;
      disposals.push({
        asset: e.asset, qty: q, acquired: new Date(lot.t).toISOString().slice(0, 10), disposed: new Date(e.t).toISOString().slice(0, 10),
        proceeds: round(proceeds), basis: round(basis), gain: round(proceeds - basis), term: e.t - lot.t > LONG_TERM_MS ? "long" : "short", txHash: e.txHash,
      });
      lot.qty -= q;
      left -= q;
      if (lot.qty <= 1e-12) book.shift();
    }
  }

  for (const e of evs) {
    switch (e.type) {
      case "buy": open(e.asset, e.qty, (e.qty * e.priceUsd + e.feeUsd) / e.qty, e.t); break;
      case "sell": dispose(e, e.priceUsd); break;
      case "income": income += e.qty * e.priceUsd; open(e.asset, e.qty, e.priceUsd, e.t); break;
      case "expense": expenses += e.qty * e.priceUsd; dispose(e, e.priceUsd); break;
      case "fee": fees += e.qty * e.priceUsd; dispose({ ...e, feeUsd: 0 }, e.priceUsd); break;
      case "transfer_in": if (e.priceUsd) open(e.asset, e.qty, e.priceUsd, e.t); break;
      case "transfer_out": break;
      default: throw new Error(`unknown event type ${e.type}`);
    }
  }

  const holdings = [...lots.entries()].map(([asset, ls]) => {
    const qty = ls.reduce((s, l) => s + l.qty, 0);
    const basis = ls.reduce((s, l) => s + l.qty * l.costPerUnit, 0);
    const mark = marks[asset];
    return { asset, qty: round(qty, 8), costBasis: round(basis), mark: mark ?? null, marketValue: mark != null ? round(qty * mark) : null, unrealized: mark != null ? round(qty * mark - basis) : null };
  }).filter((h) => h.qty > 0);

  const sum = (arr, f) => round(arr.reduce((s, x) => s + f(x), 0));
  const short = disposals.filter((d) => d.term === "short"), long = disposals.filter((d) => d.term === "long");
  const totalAssets = sum(holdings, (h) => h.marketValue ?? h.costBasis);

  return {
    method,
    summary: {
      shortTermGain: sum(short, (d) => d.gain), longTermGain: sum(long, (d) => d.gain),
      ordinaryIncome: round(income), deductibleExpenses: round(expenses), fees: round(fees),
      disposals: disposals.length,
    },
    balanceSheet: { asOf: new Date().toISOString(), assets: holdings, totalAssets, liabilities: 0, equity: totalAssets },
    disposals,
  };
}

export function form8949Csv(report) {
  const head = "Description,Date Acquired,Date Sold,Proceeds,Cost Basis,Gain or Loss,Term,Tx";
  const rows = report.disposals.map((d) => [`${d.qty} ${d.asset}`, d.acquired, d.disposed, d.proceeds.toFixed(2), d.basis.toFixed(2), d.gain.toFixed(2), d.term, d.txHash ?? ""].join(","));
  return [head, ...rows].join("\n");
}

function round(n, dp = 2) {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}
