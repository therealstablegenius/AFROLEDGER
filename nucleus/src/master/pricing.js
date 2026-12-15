// AFK/GDK as shop payment tokens, and honest dual pricing.
//
// In the master marketplace the koins are integrated as payment tokens for
// the Shop and Creators venues (AfroMarket's payment-token allowlist). They
// are TEST tokens: practice koins for the genesis rehearsal, with no
// monetary value, not redeemable, and not a promise of any live amount or
// price. There is deliberately no trading pair for them — the Exchange
// stays gated behind independent audit and legal review (Gates 2 and 3).
//
// Supply is fixed at 100,000 each for GDK and AFK (Howard's direction,
// 2026-11-21), minted once. The mock tokens used in contract tests mirror
// that supply on the local chain only.

export const KOIN_INFO = {
  AFK: { symbol: "AFK", name: "AFROKOIN", fixedSupply: 100_000, decimals: 18, testToken: true, paymentToken: true },
  GDK: { symbol: "GDK", name: "GOD KOIN", fixedSupply: 100_000, decimals: 18, testToken: true, paymentToken: true },
};

export const TEST_TOKEN_NOTICE =
  "Test tokens are practice koins with no monetary value. They are not redeemable, " +
  "not an investment, and not a promise of any live amount or price. Balances may not carry over.";

export function formatUsd(cents) {
  const c = Math.round(Number(cents));
  const sign = c < 0 ? "-" : "";
  const abs = Math.abs(c);
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

// Prices displayable in dollars + koins side by side. The conversion uses an
// operator-set display rate for rehearsal pricing only — it is not a market
// price, because test tokens have no market and no monetary value.
export function dualPrice({ usdCents, koin = "AFK", koinsPerUsd }) {
  if (!KOIN_INFO[koin]) throw new Error(`unknown koin ${koin} (expected AFK or GDK)`);
  if (!(Number(usdCents) >= 0)) throw new Error("usdCents must be zero or positive");
  if (!(Number(koinsPerUsd) > 0)) throw new Error("koinsPerUsd display rate must be positive");

  const amount = (Number(usdCents) / 100) * Number(koinsPerUsd);
  const rounded = Math.round(amount * 100) / 100;
  const koinAmount = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0$/, "");

  return {
    usd: formatUsd(usdCents),
    usdCents: Math.round(Number(usdCents)),
    koin,
    koinAmount,
    display: `${formatUsd(usdCents)} · ${koinAmount} ${koin}`,
    rate: {
      koinsPerUsd: Number(koinsPerUsd),
      basis: "operator display rate for test-token rehearsal pricing — not a market price",
    },
    testToken: true,
    notice: TEST_TOKEN_NOTICE,
  };
}
