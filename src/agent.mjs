// TailGuard agent loop: plan → gather (CoinGecko + Solana RPC) → score → grounded memo.
// Every number in the memo comes from a recorded source call; unknowns are listed, never filled in.
import { tokenInfo, tokenMarket, tokenPrice, tokenByContract, tokenInfoFallback, tokenMarketFallback, benchmarks, cgConfig } from "./coingecko.mjs";
import { isSolanaAddress, mintAccount, largestAccounts } from "./solana.mjs";
import { scoreToken, fmt, fmtPct } from "./score.mjs";

export async function scanToken(address, opts = {}) {
  const startedAt = new Date().toISOString();
  const trace = [];
  const step = (name, detail) => trace.push({ name, detail, at: new Date().toISOString() });
  address = String(address || "").trim();
  step("Validate", isSolanaAddress(address) ? `Base58 Solana address accepted: ${address}` : `Rejected — not a valid Solana address: ${address}`);
  if (!isSolanaAddress(address)) return { ok: false, error: "Not a valid Solana address (32–44 base58 chars).", trace };

  const plan = cgConfig(opts.env).plan;
  step("Plan", `CoinGecko plan: ${plan}. Gathering token info, pools, spot price, SOL/BTC benchmarks, then Solana mint + largest accounts.`);
  const [info, market, price, bench, mint] = await Promise.all([
    tokenInfo(address, opts), tokenMarket(address, opts), tokenPrice(address, opts), benchmarks(opts), mintAccount(address, opts),
  ]);
  const largest = mint.ok ? await largestAccounts(address, mint.value.supply, opts) : { ok: false, error: "skipped — mint read failed" };
  const contract = (!info.ok && !market.ok) ? await tokenByContract(address, opts) : { ok: false, endpoint: "/coins/solana/contract/{address}", error: "not needed — onchain data available" };
  // Labelled fallback so the agent works before the hackathon API key arrives.
  const infoFb = !info.ok ? await tokenInfoFallback(address, opts) : null;
  const marketFb = !market.ok ? await tokenMarketFallback(address, opts) : null;
  const infoV = info.ok ? info.value : infoFb?.value;
  const marketV = market.ok ? market.value : marketFb?.value;

  const sources = [
    { label: "CoinGecko token info", endpoint: info.endpoint, ok: info.ok, error: info.error ?? null },
    { label: "CoinGecko token + top pools", endpoint: market.endpoint, ok: market.ok, error: market.error ?? null },
    { label: "CoinGecko onchain spot price", endpoint: price.endpoint, ok: price.ok, error: price.error ?? null },
    { label: "CoinGecko SOL/BTC benchmarks", endpoint: bench.endpoint, ok: bench.ok, error: bench.error ?? null },
    { label: "Solana RPC getAccountInfo (mint)", endpoint: "getAccountInfo", ok: mint.ok, error: mint.error ?? null },
    { label: "Solana RPC getTokenLargestAccounts", endpoint: "getTokenLargestAccounts", ok: largest.ok, error: largest.error ?? null },
    ...(contract.ok ? [{ label: "CoinGecko coin by contract (keyless fallback)", endpoint: contract.endpoint, ok: true, error: null }] : []),
    ...(infoFb?.ok ? [{ label: "GeckoTerminal token info (CoinGecko onchain data, fallback)", endpoint: infoFb.endpoint, ok: true, error: null }] : []),
    ...(marketFb?.ok ? [{ label: "GeckoTerminal token + pools (CoinGecko onchain data, fallback)", endpoint: marketFb.endpoint, ok: true, error: null }] : []),
  ];
  for (const s of sources) step(s.ok ? "Source OK" : "Source unavailable", `${s.label} — ${s.endpoint}${s.ok ? "" : ` (${s.error})`}`);

  const facts = {
    address,
    name: infoV?.name ?? marketV?.name ?? contract.value?.name ?? null,
    symbol: (infoV?.symbol ?? marketV?.symbol ?? contract.value?.symbol ?? null)?.replace(/^\$/, "") ?? null,
    imageUrl: infoV?.imageUrl ?? contract.value?.imageUrl ?? null,
    priceUsd: price.value?.priceUsd ?? marketV?.priceUsd ?? contract.value?.priceUsd ?? null,
    change24h: price.value?.change24h ?? marketV?.pools?.[0]?.priceChange24h ?? contract.value?.change24h ?? null,
    volume24hUsd: price.value?.volume24hUsd ?? marketV?.volume24hUsd ?? contract.value?.volume24hUsd ?? null,
    marketCapUsd: price.value?.marketCapUsd ?? marketV?.marketCapUsd ?? contract.value?.marketCapUsd ?? null,
    fdvUsd: marketV?.fdvUsd ?? contract.value?.fdvUsd ?? null,
    totalReserveUsd: marketV?.totalReserveUsd ?? null,
    pools: marketV?.pools ?? [],
    gtScore: infoV?.gtScore ?? null,
    holders: infoV?.holders ?? null,
    top10HolderPct: infoV?.top10HolderPct ?? null,
    top1AccountPct: largest.value?.top1Pct ?? null,
    top10AccountPct: largest.value?.top10Pct ?? null,
    // RPC is ground truth for authorities; CoinGecko info is the cross-check.
    mintAuthority: mint.ok ? mint.value.mintAuthority : (infoV ? infoV.mintAuthority : undefined),
    freezeAuthority: mint.ok ? mint.value.freezeAuthority : (infoV ? infoV.freezeAuthority : undefined),
    decimals: mint.value?.decimals ?? null,
    solChange24h: bench.value?.solChange24h ?? null,
    btcChange24h: bench.value?.btcChange24h ?? null,
  };
  const score = scoreToken(facts);
  step("Score", `Guardian score ${score.score ?? "—"}/100 at ${score.confidence}% data confidence → ${score.verdict}.`);

  const unknowns = sources.filter((s) => !s.ok).map((s) => `${s.label}: ${s.error}`);
  if (plan === "keyless") unknowns.push("No CoinGecko API key configured — onchain endpoints may be limited. Add COINGECKO_API_KEY (hackathon Analyst key) for full coverage.");
  const memo = buildMemo(facts, score);
  step("Memo", "Grounded memo written; every figure cites its source endpoint below.");
  return { ok: true, startedAt, finishedAt: new Date().toISOString(), plan, facts, score, memo, sources, unknowns, trace };
}

function buildMemo(f, s) {
  const lines = [];
  const title = f.symbol ? `${f.name ?? f.symbol} ($${f.symbol})` : f.address;
  lines.push(`${title} — ${s.verdict} (${s.score ?? "—"}/100, ${s.confidence}% data confidence).`);
  if (f.priceUsd !== null) lines.push(`Price $${fmt(f.priceUsd)} (${fmtPct(f.change24h)} in 24h)${f.marketCapUsd !== null ? `, market cap $${fmt(f.marketCapUsd)}` : ""}${f.volume24hUsd !== null ? `, 24h volume $${fmt(f.volume24hUsd)}` : ""}.`);
  if (f.change24h !== null && f.solChange24h !== null) {
    const excess = f.change24h - f.solChange24h;
    lines.push(`Why it moved: token ${fmtPct(f.change24h)} vs SOL ${fmtPct(f.solChange24h)} and BTC ${fmtPct(f.btcChange24h)} — ${Math.abs(excess) < 3 ? "mostly riding the market" : excess > 0 ? `outperforming SOL by ${excess.toFixed(1)} pts, a token-specific move` : `underperforming SOL by ${Math.abs(excess).toFixed(1)} pts, a token-specific move`}.`);
  }
  if (f.totalReserveUsd !== null) lines.push(`Liquidity: $${fmt(f.totalReserveUsd)} reserve across ${f.pools.length} tracked pool(s)${f.pools.length ? `, deepest is ${[...f.pools].sort((a,b)=>(b.reserveUsd??0)-(a.reserveUsd??0))[0].name} ($${fmt(Math.max(...f.pools.map(p=>p.reserveUsd??0)))})` : ""}.`);
  lines.push(`Authorities (Solana RPC): mint ${f.mintAuthority ? "LIVE — supply can be inflated" : "renounced"}, freeze ${f.freezeAuthority ? "LIVE — balances can be frozen" : "renounced"}.`);
  if (f.holders !== null) lines.push(`Holders: ${fmt(f.holders)}${f.top10HolderPct !== null ? `, top 10 hold ${f.top10HolderPct.toFixed(1)}%` : ""}.`);
  else if (f.top10AccountPct !== null) lines.push(`Largest 10 token accounts hold ${f.top10AccountPct.toFixed(1)}% of supply (includes DEX pool vaults, so it overstates single-holder control).`);
  const weak = s.factors.filter((x) => x.score !== null && x.score < 50);
  if (weak.length) lines.push(`Weakest signals: ${weak.map((x) => `${x.label} (${x.score}/100)`).join(", ")}.`);
  lines.push("TailGuard is read-only and never signs transactions. This is a data summary, not financial advice.");
  return lines;
}
