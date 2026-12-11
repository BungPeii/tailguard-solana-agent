import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreToken, diffAlerts } from "../src/score.mjs";
import { isSolanaAddress } from "../src/solana.mjs";

const healthy = { totalReserveUsd: 2_000_000, volume24hUsd: 500_000, mintAuthority: null, freezeAuthority: null, top10HolderPct: 25, holders: 50_000, gtScore: 90 };
const rug = { totalReserveUsd: 800, volume24hUsd: 90_000, mintAuthority: "SomeWallet1111111111111111111111111111111", freezeAuthority: "SomeWallet1111111111111111111111111111111", top10HolderPct: 82, holders: 40, gtScore: 12 };

test("healthy token passes, rug-shaped token is avoided", () => {
  assert.equal(scoreToken(healthy).verdict, "GUARDIAN PASS");
  assert.ok(scoreToken(healthy).score >= 75);
  assert.equal(scoreToken(rug).verdict, "AVOID");
  assert.ok(scoreToken(rug).score < 35);
});

test("missing data lowers confidence, never invents a score", () => {
  const s = scoreToken({ totalReserveUsd: null, volume24hUsd: null, mintAuthority: undefined, freezeAuthority: undefined, top10HolderPct: null, holders: null, gtScore: null });
  assert.equal(s.score, null);
  assert.equal(s.confidence, 0);
  assert.equal(s.verdict, "INSUFFICIENT DATA");
});

test("live mint authority alone caps the authority factor", () => {
  const s = scoreToken({ ...healthy, mintAuthority: "X" });
  assert.equal(s.factors.find((f) => f.key === "authorities").score, 40);
});

test("wash-trade turnover is penalised", () => {
  const s = scoreToken({ ...healthy, totalReserveUsd: 10_000, volume24hUsd: 5_000_000 });
  assert.ok(s.factors.find((f) => f.key === "turnover").score <= 15);
});

test("address validation", () => {
  assert.ok(isSolanaAddress("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"));
  assert.ok(!isSolanaAddress("0x1234"));
  assert.ok(!isSolanaAddress("not an address!!"));
  assert.ok(!isSolanaAddress(""));
});

test("alert diffing catches liquidity drain and score collapse", () => {
  const prev = { facts: { totalReserveUsd: 100_000, priceUsd: 1, mintAuthority: null, freezeAuthority: null }, score: { score: 80 } };
  const next = { facts: { totalReserveUsd: 40_000, priceUsd: 0.5, mintAuthority: null, freezeAuthority: null }, score: { score: 55 } };
  const alerts = diffAlerts(prev, next);
  assert.ok(alerts.some((a) => a.level === "critical" && /Liquidity dropped/.test(a.text)));
  assert.ok(alerts.some((a) => /score fell/.test(a.text)));
  assert.equal(diffAlerts(null, next).length, 0);
  assert.equal(diffAlerts(prev, prev).length, 0);
});
