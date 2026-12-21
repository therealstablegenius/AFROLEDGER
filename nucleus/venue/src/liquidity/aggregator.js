// Aggregated liquidity: internal CLOB + external market-maker RFQ quotes, routed for best execution.
// External MMs plug in as adapters: { name, async quote(symbol, side, qtyLots) -> [{price, qty}] | [] }

/** Adapter that asks a market maker's HTTP RFQ endpoint for firm quotes. */
export class HttpRfqAdapter {
  constructor({ name, url, apiKey, timeoutMs = 150 }) {
    Object.assign(this, { name, url, apiKey, timeoutMs });
  }
  async quote(symbol, side, qty) {
    const ctl = AbortSignal.timeout(this.timeoutMs); // a slow MM is skipped, not waited on
    try {
      const r = await fetch(this.url, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({ symbol, side, qty }),
        signal: ctl,
      });
      if (!r.ok) return [];
      const body = await r.json();
      return (body.levels || []).map((l) => ({ price: Number(l.price), qty: Number(l.qty), quoteId: body.quoteId }));
    } catch {
      return [];
    }
  }
}

/** Deterministic adapter for dev/tests: quotes a ladder around a reference price. */
export class StaticLadderAdapter {
  constructor({ name, ref, spreadTicks = 2, stepTicks = 1, levels = 5, size = 100 }) {
    Object.assign(this, { name, ref, spreadTicks, stepTicks, levels, size });
  }
  async quote(symbol, side) {
    const out = [];
    for (let i = 0; i < this.levels; i++) {
      const off = this.spreadTicks + i * this.stepTicks;
      out.push({ price: side === "buy" ? this.ref + off : this.ref - off, qty: this.size });
    }
    return out;
  }
}

export class LiquidityAggregator {
  constructor(exchange, adapters = []) {
    this.exchange = exchange;
    this.adapters = adapters;
  }

  /**
   * Best-execution route for a taker order of `qty` lots.
   * @returns {{legs: {venue:string, price:number, qty:number}[], filled:number, avgPrice:number|null, unfilled:number}}
   */
  async route(symbol, side, qty) {
    const book = this.exchange.book(symbol);
    const ladder = [];
    const internal = side === "buy" ? book.asks : book.bids;
    for (const p of internal.prices) ladder.push({ venue: "afroledger-clob", price: p, qty: internal.levels.get(p).total });

    const quotes = await Promise.all(this.adapters.map(async (a) => (await a.quote(symbol, side, qty)).map((q) => ({ venue: a.name, ...q }))));
    for (const q of quotes.flat()) if (q.qty > 0 && q.price > 0) ladder.push(q);

    // best price first; on ties prefer our own book (no counterparty/settlement risk)
    ladder.sort((a, b) => (side === "buy" ? a.price - b.price : b.price - a.price) || (a.venue === "afroledger-clob" ? -1 : 1));

    let left = qty, notional = 0;
    const legs = [];
    for (const l of ladder) {
      if (left === 0) break;
      const take = Math.min(left, l.qty);
      const prev = legs.find((x) => x.venue === l.venue && x.price === l.price);
      if (prev) prev.qty += take;
      else legs.push({ venue: l.venue, price: l.price, qty: take, quoteId: l.quoteId });
      notional += take * l.price;
      left -= take;
    }
    const filled = qty - left;
    return { symbol, side, legs, filled, unfilled: left, avgPrice: filled ? notional / filled : null };
  }

  /** Execute: internal legs hit the CLOB now; external legs are returned for the hedger to settle. */
  async execute(symbol, side, qty, owner) {
    const plan = await this.route(symbol, side, qty);
    const internalQty = plan.legs.filter((l) => l.venue === "afroledger-clob").reduce((s, l) => s + l.qty, 0);
    const worstInternal = plan.legs.filter((l) => l.venue === "afroledger-clob").map((l) => l.price);
    let fills = [];
    if (internalQty > 0) {
      const limit = side === "buy" ? Math.max(...worstInternal) : Math.min(...worstInternal);
      fills = this.exchange.book(symbol).place({ side, type: "limit", price: limit, qty: internalQty, owner, tif: "IOC" }).fills;
    }
    return { plan, fills, external: plan.legs.filter((l) => l.venue !== "afroledger-clob") };
  }
}

/** Dev market maker: seeds a symmetric ladder so the book isn't empty. */
export function seedBook(book, { ref, spreadTicks = 2, levels = 10, size = 50, owner = "mm-seed" }) {
  for (let i = 0; i < levels; i++) {
    book.place({ side: "buy", price: ref - spreadTicks - i, qty: size + i * 10, owner, postOnly: true });
    book.place({ side: "sell", price: ref + spreadTicks + i, qty: size + i * 10, owner, postOnly: true });
  }
}
