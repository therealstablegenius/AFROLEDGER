// Minimal FIX 4.4 order-entry gateway for institutional / algorithmic clients.
// Supports: Logon(A), Heartbeat(0), TestRequest(1), Logout(5), NewOrderSingle(D), OrderCancelRequest(F)
// -> ExecutionReport(8). Put it behind TLS (stunnel / NLB) in production; FIX itself is plaintext.
import net from "node:net";
import { randomUUID } from "node:crypto";

const SOH = "\x01";

export function encode(fields) {
  // fields: [[tag, value], ...] excluding 8/9/10
  const body = fields.map(([t, v]) => `${t}=${v}${SOH}`).join("");
  const head = `8=FIX.4.4${SOH}9=${Buffer.byteLength(body)}${SOH}`;
  const sum = [...Buffer.from(head + body)].reduce((s, b) => s + b, 0) % 256;
  return `${head}${body}10=${String(sum).padStart(3, "0")}${SOH}`;
}

export function decode(msg) {
  const m = new Map();
  for (const kv of msg.split(SOH)) {
    if (!kv) continue;
    const i = kv.indexOf("=");
    m.set(kv.slice(0, i), kv.slice(i + 1));
  }
  return m;
}

/** Splits a TCP byte stream into complete FIX messages, validating BodyLength and CheckSum. */
export function* frames(bufState) {
  while (true) {
    const s = bufState.buf;
    const start = s.indexOf(`8=FIX`);
    if (start < 0) { bufState.buf = ""; return; }
    const blStart = s.indexOf(`${SOH}9=`, start);
    if (blStart < 0) return;
    const blEnd = s.indexOf(SOH, blStart + 3);
    if (blEnd < 0) return;
    const bodyLen = Number(s.slice(blStart + 3, blEnd));
    const bodyStart = blEnd + 1;
    const csStart = bodyStart + bodyLen;
    if (s.length < csStart + 7) return;
    const raw = s.slice(start, csStart + 7);
    bufState.buf = s.slice(csStart + 7);
    const sum = [...Buffer.from(s.slice(start, csStart))].reduce((a, b) => a + b, 0) % 256;
    const ok = raw.slice(-7, -1) === `10=${String(sum).padStart(3, "0")}`;
    yield { raw, ok };
  }
}

const ts = () => new Date().toISOString().replace(/-/g, "").replace("T", "-").replace("Z", "").slice(0, 21);
const TIF = { 0: "GTC", 1: "GTC", 3: "IOC", 4: "FOK" };

export function startFixGateway({ exchange, port = 9878, compIds = [], targetCompId = "AFROLEDGER" }) {
  const server = net.createServer((sock) => {
    const st = { buf: "", loggedIn: false, sender: null, outSeq: 1, hb: 30, clOrd: new Map() };
    const send = (type, fields) => {
      sock.write(encode([[35, type], [49, targetCompId], [56, st.sender ?? "?"], [34, st.outSeq++], [52, ts()], ...fields]));
    };
    const reject = (reason) => send("3", [[58, reason]]);
    const timer = setInterval(() => st.loggedIn && send("0", []), 30_000);

    function execReport(symbol, clOrdId, order, fill, execType) {
      const ordStatus = { open: "0", new: "0", partially_filled: "1", filled: "2", cancelled: "4", partially_filled_cancelled: "4", killed: "4", rejected: "8" }[order.status] ?? "0";
      const filled = order.qty - order.remaining;
      send("8", [
        [37, order.id], [11, clOrdId], [17, randomUUID()], [150, execType], [39, ordStatus], [55, symbol], [54, order.side === "buy" ? 1 : 2],
        [38, exchange.fromLots(symbol, order.qty)], [151, exchange.fromLots(symbol, order.remaining)], [14, exchange.fromLots(symbol, filled)],
        ...(fill ? [[32, exchange.fromLots(symbol, fill.qty)], [31, exchange.fromTicks(symbol, fill.price)]] : []),
        ...(order.reason ? [[58, order.reason]] : []),
      ]);
    }

    sock.on("data", (chunk) => {
      st.buf += chunk.toString("latin1");
      for (const { raw, ok } of frames(st)) {
        if (!ok) { reject("bad checksum"); continue; }
        const m = decode(raw);
        const type = m.get("35");
        if (!st.loggedIn) {
          if (type !== "A") { sock.end(); return; }
          const sender = m.get("49");
          if (compIds.length && !compIds.includes(sender)) { st.sender = sender; send("5", [[58, "unknown SenderCompID"]]); sock.end(); return; }
          st.sender = sender;
          st.loggedIn = true;
          st.hb = Number(m.get("108") || 30);
          send("A", [[98, 0], [108, st.hb]]);
          continue;
        }
        try {
          if (type === "0") continue;
          if (type === "1") { send("0", [[112, m.get("112")]]); continue; }
          if (type === "5") { send("5", []); sock.end(); return; }
          if (type === "D") {
            const symbol = m.get("55"), clOrdId = m.get("11");
            const side = m.get("54") === "1" ? "buy" : "sell";
            const otype = m.get("40") === "1" ? "market" : "limit";
            const { order, fills } = exchange.book(symbol).place({
              side, type: otype, qty: exchange.toLots(symbol, m.get("38")),
              price: otype === "limit" ? exchange.toTicks(symbol, m.get("44")) : undefined,
              tif: TIF[m.get("59") ?? "1"] ?? "GTC", owner: `fix:${st.sender}`, clientId: clOrdId,
            });
            st.clOrd.set(clOrdId, { symbol, id: order.id });
            if (order.status === "rejected") { execReport(symbol, clOrdId, order, null, "8"); continue; }
            execReport(symbol, clOrdId, { ...order, remaining: order.qty, status: "new" }, null, "0");
            let rem = order.qty;
            for (const f of fills) {
              rem -= f.qty;
              execReport(symbol, clOrdId, { ...order, remaining: rem, status: rem === 0 ? "filled" : "partially_filled" }, f, "F");
            }
            if (["cancelled", "partially_filled_cancelled", "killed"].includes(order.status)) execReport(symbol, clOrdId, order, null, "4");
            continue;
          }
          if (type === "F") {
            const orig = st.clOrd.get(m.get("41"));
            if (!orig) { send("9", [[11, m.get("11")], [41, m.get("41")], [39, "8"], [434, 1], [102, 1]]); continue; }
            const o = exchange.book(orig.symbol).cancel(orig.id, `fix:${st.sender}`);
            if (!o) { send("9", [[11, m.get("11")], [41, m.get("41")], [39, "8"], [434, 1], [102, 0]]); continue; }
            execReport(orig.symbol, m.get("11"), o, null, "4");
            continue;
          }
          reject(`unsupported MsgType ${type}`);
        } catch (e) {
          reject(e.message);
        }
      }
    });
    sock.on("close", () => clearInterval(timer));
    sock.on("error", () => clearInterval(timer));
  });
  server.listen(port);
  return server;
}
