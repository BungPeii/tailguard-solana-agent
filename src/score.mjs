// Explainable guardian score. TailGuard's own model — NOT a CoinGecko field.
// Missing inputs lower confidence instead of being invented.
const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const logScore = (v, floor, ceil) => (v === null || v <= 0 ? null : clamp(((Math.log10(v) - Math.log10(floor)) / (Math.log10(ceil) - Math.log10(floor))) * 100));

export function scoreToken(f) {
  const factors = [];
  const add = (key, label, weight, score, detail) => factors.push({ key, label, weight, score: score === null ? null : Math.round(clamp(score)), detail });

  add("liquidity", "Pool liquidity depth", 25, logScore(f.totalReserveUsd, 1_000, 5_000_000),
    f.totalReserveUsd === null ? "No pool reserve data returned" : `$${fmt(f.totalReserveUsd)} total reserve across tracked pools`);
  const turnover = f.volume24hUsd !== null && f.totalReserveUsd ? f.volume24hUsd / f.totalReserveUsd : null;
  add("turnover", "Volume vs liquidity (wash-trade smell test)", 15,
    turnover === null ? null : turnover > 20 ? 15 : turnover > 8 ? 45 : turnover > 0.02 ? 85 : 40,
    turnover === null ? "Volume or reserve missing" : `24h volume is ${turnover.toFixed(2)}x pool reserve`);
  add("authorities", "Mint & freeze authority", 20,
    f.mintAuthority === undefined && f.freezeAuthority === undefined ? null
      : (f.mintAuthority ? 0 : 60) + (f.freezeAuthority ? 0 : 40),
    f.mintAuthority === undefined && f.freezeAuthority === undefined ? "Authority data unavailable from RPC and CoinGecko"
      : `Mint authority: ${f.mintAuthority ? "LIVE (supply can inflate)" : "renounced"} · Freeze authority: ${f.freezeAuthority ? "LIVE (balances can be frozen)" : "renounced"}`);
  const conc = f.top10HolderPct ?? f.top10AccountPct ?? null;
  add("concentration", "Top-10 concentration", 15, conc === null ? null : clamp(100 - Math.max(0, conc - 20) * 1.6),
    conc === null ? "Holder distribution unavailable" : `Top 10 hold ${conc.toFixed(1)}%${f.top10HolderPct != null ? " (CoinGecko holders)" : " (largest accounts incl. pool vaults)"}`);
  add("holders", "Holder base", 10, logScore(f.holders, 50, 100_000),
    f.holders === null || f.holders === undefined ? "Holder count unavailable" : `${fmt(f.holders)} holders`);
  add("gt", "CoinGecko GT Score", 15, f.gtScore ?? null,
    f.gtScore === null || f.gtScore === undefined ? "GT Score unavailable (needs CoinGecko onchain access)" : `GT Score ${Number(f.gtScore).toFixed(1)}/100`);

  const known = factors.filter((x) => x.score !== null);
  const knownWeight = known.reduce((s, x) => s + x.weight, 0);
  const totalWeight = factors.reduce((s, x) => s + x.weight, 0);
  const score = knownWeight ? Math.round(known.reduce((s, x) => s + x.score * x.weight, 0) / knownWeight) : null;
  const confidence = Math.round((knownWeight / totalWeight) * 100);
  const verdict = score === null ? "INSUFFICIENT DATA" : confidence < 35 ? "PROVISIONAL — LOW DATA" : score >= 75 ? "GUARDIAN PASS" : score >= 55 ? "WATCH" : score >= 35 ? "HIGH RISK" : "AVOID";
  return { score, confidence, verdict, factors, turnover };
}

export function diffAlerts(prev, next) {
  if (!prev || !next) return [];
  const alerts = [];
  const pct = (a, b) => (a && b !== null && b !== undefined ? ((b - a) / a) * 100 : null);
  const liq = pct(prev.facts?.totalReserveUsd, next.facts?.totalReserveUsd);
  if (liq !== null && liq <= -20) alerts.push({ level: "critical", text: `Liquidity dropped ${Math.abs(liq).toFixed(1)}% since last scan ($${fmt(prev.facts.totalReserveUsd)} → $${fmt(next.facts.totalReserveUsd)}).` });
  if (prev.score?.score != null && next.score?.score != null && next.score.score - prev.score.score <= -10)
    alerts.push({ level: "warning", text: `Guardian score fell ${prev.score.score} → ${next.score.score}.` });
  const price = pct(prev.facts?.priceUsd, next.facts?.priceUsd);
  if (price !== null && Math.abs(price) >= 25) alerts.push({ level: "warning", text: `Price moved ${price > 0 ? "+" : ""}${price.toFixed(1)}% since last scan.` });
  if (!prev.facts?.mintAuthority && next.facts?.mintAuthority) alerts.push({ level: "critical", text: "Mint authority appeared where none was recorded — investigate before trusting this token." });
  if (!prev.facts?.freezeAuthority && next.facts?.freezeAuthority) alerts.push({ level: "critical", text: "Freeze authority appeared where none was recorded." });
  return alerts;
}

export const fmt = (n) => n === null || n === undefined ? "—" : Intl.NumberFormat("en-US", { maximumFractionDigits: n < 1 ? 6 : 0 }).format(n);
export const fmtPct = (n) => n === null || n === undefined ? "—" : `${n > 0 ? "+" : ""}${Number(n).toFixed(2)}%`;
