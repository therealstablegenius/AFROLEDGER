// Price-time priority central limit order book.
// Prices and sizes are integers (ticks and lots) so matching never touches floating point;
// the API layer converts to/from decimals using the market's tick/lot sizes.
import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";

function insertSorted(arr, v, desc) {
  let lo = 0, hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (desc ? arr[mid] > v : arr[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  arr.splice(lo, 0, v);
}

class Side {
  constructor(desc) {
    this.desc = desc;      // bids: highest first
    this.prices = [];
    this.levels = new Map(); // price -> { price, total, orders: [] }
  }
  best() { return this.prices.length ? this.levels.get(this.prices[0]) : null; }
  add(order) {
    let lvl = this.levels.get(order.price);
    if (!lvl) {
      lvl = { price: order.price, total: 0, orders: [] };
      this.levels.set(order.price, lvl);
      insertSorted(this.prices, order.price, this.desc);
    }
    lvl.orders.push(order);
    lvl.total += order.remaining;
  }
  removeLevelIfEmpty(lvl) {
    if (lvl.orders.length === 0) {
      this.levels.delete(lvl.price);
      this.prices.splice(this.prices.indexOf(lvl.price), 1);
    }
  }
  depth(n) {
    return this.prices.slice(0, n).map((p) => [p, this.levels.get(p).total]);
  }
}

export class OrderBook extends EventEmitter {
  constructor(symbol) {
    super();
    this.symbol = symbol;
    this.bids = new Side(true);
    this.asks = new Side(false);
    this.orders = new Map();
    this.seq = 0;
    this.lastTrade = null;
  }

  mid() {
    const b = this.bids.best(), a = this.asks.best();
    if (b && a) return (b.price + a.price) / 2;
    return b?.price ?? a?.price ?? this.lastTrade?.price ?? null;
  }

  /**
   * @param {{side:'buy'|'sell', type?:'limit'|'market', price?:number, qty:number, owner?:string,
   *          tif?:'GTC'|'IOC'|'FOK', postOnly?:boolean, clientId?:string}} o
   */
  place(o) {
    const type = o.type ?? "limit";
    const tif = o.tif ?? (type === "market" ? "IOC" : "GTC");
    if (!["buy", "sell"].includes(o.side)) throw new Error("side must be buy|sell");
    if (!Number.isInteger(o.qty) || o.qty <= 0) throw new Error("qty must be a positive integer (lots)");
    if (type === "limit" && (!Number.isInteger(o.price) || o.price <= 0)) throw new Error("price must be a positive integer (ticks)");

    const order = {
      id: o.id ?? randomUUID(), clientId: o.clientId, owner: o.owner ?? "anon", side: o.side, type, tif,
      price: type === "market" ? null : o.price, qty: o.qty, remaining: o.qty, status: "new", ts: Date.now(),
    };
    const book = o.side === "buy" ? this.asks : this.bids;
    const crosses = (lvlPrice) => order.price === null || (o.side === "buy" ? lvlPrice <= order.price : lvlPrice >= order.price);

    if (o.postOnly) {
      const best = book.best();
      if (best && crosses(best.price)) {
        order.status = "rejected";
        order.reason = "post-only would take liquidity";
        return { order, fills: [] };
      }
    }
    if (tif === "FOK") {
      let avail = 0;
      for (const p of book.prices) {
        if (!crosses(p)) break;
        avail += book.levels.get(p).total;
        if (avail >= order.qty) break;
      }
      if (avail < order.qty) {
        order.status = "killed";
        return { order, fills: [] };
      }
    }

    const fills = [];
    while (order.remaining > 0) {
      const lvl = book.best();
      if (!lvl || !crosses(lvl.price)) break;
      const maker = lvl.orders[0];
      const q = Math.min(order.remaining, maker.remaining);
      maker.remaining -= q;
      order.remaining -= q;
      lvl.total -= q;
      const fill = {
        seq: ++this.seq, symbol: this.symbol, price: lvl.price, qty: q, takerSide: order.side,
        makerOrderId: maker.id, takerOrderId: order.id, maker: maker.owner, taker: order.owner, ts: Date.now(),
      };
      fills.push(fill);
      this.lastTrade = fill;
      if (maker.remaining === 0) {
        maker.status = "filled";
        lvl.orders.shift();
        this.orders.delete(maker.id);
        book.removeLevelIfEmpty(lvl);
      } else {
        maker.status = "partially_filled";
      }
      this.emit("trade", fill);
    }

    if (order.remaining === 0) order.status = "filled";
    else if (order.type === "limit" && tif === "GTC") {
      order.status = fills.length ? "partially_filled" : "open";
      (order.side === "buy" ? this.bids : this.asks).add(order);
      this.orders.set(order.id, order);
    } else {
      order.status = fills.length ? "partially_filled_cancelled" : "cancelled";
    }
    this.emit("book", this.delta());
    return { order, fills };
  }

  cancel(orderId, owner) {
    const order = this.orders.get(orderId);
    if (!order) return null;
    if (owner && order.owner !== owner) throw new Error("not your order");
    const side = order.side === "buy" ? this.bids : this.asks;
    const lvl = side.levels.get(order.price);
    lvl.orders.splice(lvl.orders.indexOf(order), 1);
    lvl.total -= order.remaining;
    side.removeLevelIfEmpty(lvl);
    this.orders.delete(orderId);
    order.status = "cancelled";
    this.emit("book", this.delta());
    return order;
  }

  snapshot(depth = 20) {
    return { symbol: this.symbol, seq: this.seq, bids: this.bids.depth(depth), asks: this.asks.depth(depth), mid: this.mid(), lastTrade: this.lastTrade };
  }

  delta() {
    return { symbol: this.symbol, seq: this.seq, bids: this.bids.depth(10), asks: this.asks.depth(10) };
  }

  /** Walk the book without trading: what would a market order of `qty` lots cost? */
  simulate(side, qty) {
    const book = side === "buy" ? this.asks : this.bids;
    const mid = this.mid();
    let left = qty, notional = 0, worst = null;
    for (const p of book.prices) {
      const take = Math.min(left, book.levels.get(p).total);
      notional += take * p;
      left -= take;
      worst = p;
      if (left === 0) break;
    }
    const filled = qty - left;
    const avg = filled ? notional / filled : null;
    const slippageBps = avg && mid ? Math.round(((side === "buy" ? avg - mid : mid - avg) / mid) * 10_000 * 100) / 100 : null;
    return { side, requested: qty, filled, unfilled: left, avgPrice: avg, worstPrice: worst, mid, slippageBps, notional };
  }
}

export class Exchange {
  constructor(markets) {
    this.books = new Map();
    this.markets = new Map();
    for (const m of markets) {
      this.markets.set(m.symbol, m);
      this.books.set(m.symbol, new OrderBook(m.symbol));
    }
  }
  book(symbol) {
    const b = this.books.get(symbol);
    if (!b) throw new Error(`unknown market ${symbol}`);
    return b;
  }
  // decimal <-> integer conversion helpers
  toTicks(symbol, price) {
    const tick = Number(this.markets.get(symbol).tick);
    return Math.round(Number(price) / tick);
  }
  toLots(symbol, qty) {
    const lot = Number(this.markets.get(symbol).lot);
    return Math.round(Number(qty) / lot);
  }
  fromTicks(symbol, t) { return t == null ? null : +(t * Number(this.markets.get(symbol).tick)).toPrecision(12); }
  fromLots(symbol, l) { return +(l * Number(this.markets.get(symbol).lot)).toPrecision(12); }

  humanSnapshot(symbol, depth = 20) {
    const s = this.book(symbol).snapshot(depth);
    const lv = ([p, q]) => [this.fromTicks(symbol, p), this.fromLots(symbol, q)];
    return { ...s, bids: s.bids.map(lv), asks: s.asks.map(lv), mid: this.fromTicks(symbol, s.mid) };
  }
}
