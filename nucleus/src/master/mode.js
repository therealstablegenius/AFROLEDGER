// Genesis mode: the opening-day configuration for the genesis group.
//
// With GENESIS_MODE=1 the marketplace presents test-token honesty up front
// (practice koins, no monetary value) and keeps the Exchange venue gated
// off while Shop, Creators, the deed board, and beacon proximity run. The
// exchange/custody surface stays behind independent audit and legal review
// (Gates 2 and 3) — genesis mode is how that gate is enforced in the API,
// not just described in a document.
import { TEST_TOKEN_NOTICE } from "./pricing.js";

export const GENESIS_BANNER =
  "Genesis rehearsal: you are practicing with test koins. They have no monetary value, " +
  "cannot be redeemed or sold, and balances may not carry over when the koins go live. " +
  "Deeds you complete and get verified are recorded from day one.";

export function genesisInfo(enabled) {
  return {
    genesis: Boolean(enabled),
    mode: enabled ? "genesis" : "full",
    banner: enabled ? GENESIS_BANNER : null,
    testTokens: {
      symbols: ["AFK", "GDK"],
      fixedSupplyEach: 100_000,
      notice: TEST_TOKEN_NOTICE,
    },
    venues: {
      shop: true,
      creators: true,
      deedBoard: true,
      beacons: true,
      exchange: !enabled,
    },
    exchangeGate: enabled
      ? "Exchange is gated off in genesis mode. It opens only after independent audit and legal review (Gates 2 and 3)."
      : null,
  };
}

// Routes that belong to the Exchange venue (order book, intents, paid
// market-data). Shop/Creators catalog reads, deeds, beacons, compliance,
// tax, and proof-of-reserves reads stay available in genesis mode.
const EXCHANGE_ROUTES = [
  /^\/v1\/orders(\/|$)/,
  /^\/v1\/intents(\/|$)/,
  /^\/v1\/premium(\/|$)/,
  /^\/v1\/book(\/|$)/,
  /^\/v1\/simulate(\/|$)/,
  /^\/v1\/markets(\/|$)/,
];

export function isExchangeRoute(path) {
  return EXCHANGE_ROUTES.some((re) => re.test(path));
}

export function genesisGate(enabled) {
  return (req, res, next) => {
    if (enabled && isExchangeRoute(req.path)) {
      return res.status(403).json({
        error: "exchange gated in genesis mode",
        detail:
          "The genesis group rehearses with test koins in the Shop, Creators, and deed board. " +
          "The Exchange opens only after independent audit and legal review (Gates 2 and 3).",
        genesis: true,
      });
    }
    next();
  };
}
