// CoinGecko API client. Pro key (hackathon Analyst) > Demo key > keyless public.
// Every call records its endpoint so the agent memo can cite its sources.
const PRO_BASE = "https://pro-api.coingecko.com/api/v3";
const PUBLIC_BASE = "https://api.coingecko.com/api/v3";

export function cgConfig(env = process.env) {
  if (env.COINGECKO_API_KEY) return { base: PRO_BASE, headers: { "x-cg-pro-api-key": env.COINGECKO_API_KEY }, plan: "pro" };
  if (env.COINGECKO_DEMO_KEY) return { base: PUBLIC_BASE, headers: { "x-cg-demo-api-key": env.COINGECKO_DEMO_KEY }, plan: "demo" };
  return { base: PUBLIC_BASE, headers: {}, plan: "keyless" };
}

async function cgGet(path, opts = {}) {
  const { env = process.env, fetchImpl = fetch, timeoutMs = 12000, baseOverride = null, noAuth = false } = opts;
  const cfg = cgConfig(env);
  const base = baseOverride || cfg.base, headers = noAuth ? {} : cfg.headers, plan = baseOverride ? "geckoterminal-fallback" : cfg.plan;
  const url = `${base}${path}`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let res = await fetchImpl(url, { headers: { accept: "application/json", ...headers }, signal: ctrl.signal });
    if ((res.status === 429 || res.status >= 500) && !opts._retried) {
      await new Promise((r) => setTimeout(r, 900));
      return cgGet(path, { ...opts, _retried: true });
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, status: res.status, plan, endpoint: path, error: body?.status?.error_message || body?.error || `HTTP ${res.status}` };
    return { ok: true, status: res.status, plan, endpoint: path, data: body };
  } catch (e) {
    return { ok: false, status: 0, plan, endpoint: path, error: e.name === "AbortError" ? "timeout" : String(e.message || e) };
  } finally { clearTimeout(t); }
}

const num = (v) => (v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

// Token identity + safety (mint/freeze authority, holders, GT Score)
export async function tokenInfo(address, opts) {
  const r = await cgGet(`/onchain/networks/solana/tokens/${address}/info`, opts);
  if (!r.ok) return r;
  const a = r.data?.data?.attributes ?? {};
  return { ...r, value: {
    name: a.name ?? null, symbol: a.symbol ?? null, imageUrl: a.image_url ?? null,
    gtScore: num(a.gt_score), mintAuthority: a.mint_authority ?? null, freezeAuthority: a.freeze_authority ?? null,
    holders: num(a.holders?.count), top10HolderPct: num(a.holders?.distribution_percentage?.top_10),
    description: a.description ?? null,
  }};
}

// Market data + top pools (liquidity, volume, price change)
export async function tokenMarket(address, opts) {
  const r = await cgGet(`/onchain/networks/solana/tokens/${address}?include=top_pools`, opts);
  if (!r.ok) return r;
  const a = r.data?.data?.attributes ?? {};
  const pools = (r.data?.included ?? []).filter((i) => i.type === "pool").map((p) => ({
    name: p.attributes?.name ?? null, address: p.attributes?.address ?? null,
    reserveUsd: num(p.attributes?.reserve_in_usd), volume24hUsd: num(p.attributes?.volume_usd?.h24),
    priceChange24h: num(p.attributes?.price_change_percentage?.h24),
    createdAt: p.attributes?.pool_created_at ?? null, dex: p.relationships?.dex?.data?.id ?? null,
  }));
  return { ...r, value: {
    name: a.name ?? null, symbol: a.symbol ?? null, priceUsd: num(a.price_usd),
    marketCapUsd: num(a.market_cap_usd), fdvUsd: num(a.fdv_usd),
    volume24hUsd: num(a.volume_usd?.h24), totalReserveUsd: num(a.total_reserve_in_usd),
    pools,
  }};
}

// Spot price by contract address (covers long-tail tokens CoinGecko does not list)
export async function tokenPrice(address, opts) {
  const path = `/onchain/simple/networks/solana/token_price/${address}?include_24hr_change=true&include_24hr_vol=true&include_market_cap=true`;
  const r = await cgGet(path, opts);
  if (!r.ok) return r;
  const a = r.data?.data?.attributes ?? {};
  const key = address.toLowerCase();
  return { ...r, value: {
    priceUsd: num(a.token_prices?.[key] ?? a.token_prices?.[address]),
    change24h: num(a.price_change_percentage_24h?.[key] ?? a.price_change_percentage_24h?.[address]),
    volume24hUsd: num(a.volume_24h?.[key] ?? a.volume_24h?.[address]),
    marketCapUsd: num(a.market_cap_usd?.[key] ?? a.market_cap_usd?.[address]),
  }};
}

// Benchmarks so the agent can separate "the market moved" from "this token moved"
export async function benchmarks(opts) {
  const r = await cgGet(`/simple/price?ids=solana,bitcoin&vs_currencies=usd&include_24hr_change=true`, opts);
  if (!r.ok) return r;
  return { ...r, value: {
    solUsd: num(r.data?.solana?.usd), solChange24h: num(r.data?.solana?.usd_24h_change),
    btcUsd: num(r.data?.bitcoin?.usd), btcChange24h: num(r.data?.bitcoin?.usd_24h_change),
  }};
}

// New-pool scout feed
export async function trendingPools(opts) {
  const r = await cgGet(`/onchain/networks/solana/trending_pools?page=1`, opts);
  if (!r.ok) return r;
  const pools = (r.data?.data ?? []).slice(0, 8).map((p) => ({
    name: p.attributes?.name ?? null, reserveUsd: num(p.attributes?.reserve_in_usd),
    volume24hUsd: num(p.attributes?.volume_usd?.h24), priceChange24h: num(p.attributes?.price_change_percentage?.h24),
    createdAt: p.attributes?.pool_created_at ?? null,
  }));
  return { ...r, value: pools };
}

// Keyless-friendly fallback: listed-coin data by Solana contract address.
// Used only when onchain endpoints are unavailable (no API key yet).
export async function tokenByContract(address, opts) {
  const r = await cgGet(`/coins/solana/contract/${address}`, opts);
  if (!r.ok) return r;
  const md = r.data?.market_data ?? {};
  return { ...r, value: {
    name: r.data?.name ?? null, symbol: (r.data?.symbol ?? "").toUpperCase() || null,
    imageUrl: r.data?.image?.small ?? null,
    priceUsd: num(md.current_price?.usd), change24h: num(md.price_change_percentage_24h),
    volume24hUsd: num(md.total_volume?.usd), marketCapUsd: num(md.market_cap?.usd), fdvUsd: num(md.fully_diluted_valuation?.usd),
  }};
}

// GeckoTerminal is CoinGecko's onchain data product; its public API needs no key.
// TailGuard uses it ONLY as a labelled fallback until a CoinGecko API key is configured,
// so the agent stays useful for anyone, while the CoinGecko API remains the primary source.
const GT_BASE = "https://api.geckoterminal.com/api/v2";
export async function tokenInfoFallback(address, opts = {}) {
  const r = await cgGet(`/networks/solana/tokens/${address}/info`, { ...opts, baseOverride: GT_BASE, noAuth: true });
  if (!r.ok) return r;
  const a = r.data?.data?.attributes ?? {};
  return { ...r, value: {
    name: a.name ?? null, symbol: a.symbol ?? null, imageUrl: a.image_url ?? null,
    gtScore: num(a.gt_score), mintAuthority: a.mint_authority ?? null, freezeAuthority: a.freeze_authority ?? null,
    holders: num(a.holders?.count), top10HolderPct: num(a.holders?.distribution_percentage?.top_10),
    description: a.description ?? null,
  }};
}
export async function tokenMarketFallback(address, opts = {}) {
  const r = await cgGet(`/networks/solana/tokens/${address}?include=top_pools`, { ...opts, baseOverride: GT_BASE, noAuth: true });
  if (!r.ok) return r;
  const a = r.data?.data?.attributes ?? {};
  const pools = (r.data?.included ?? []).filter((i) => i.type === "pool").map((p) => ({
    name: p.attributes?.name ?? null, address: p.attributes?.address ?? null,
    reserveUsd: num(p.attributes?.reserve_in_usd), volume24hUsd: num(p.attributes?.volume_usd?.h24),
    priceChange24h: num(p.attributes?.price_change_percentage?.h24),
    createdAt: p.attributes?.pool_created_at ?? null, dex: p.relationships?.dex?.data?.id ?? null,
  }));
  return { ...r, value: {
    name: a.name ?? null, symbol: a.symbol ?? null, priceUsd: num(a.price_usd),
    marketCapUsd: num(a.market_cap_usd), fdvUsd: num(a.fdv_usd),
    volume24hUsd: num(a.volume_usd?.h24), totalReserveUsd: num(a.total_reserve_in_usd), pools,
  }};
}
export async function trendingPoolsFallback(opts = {}) {
  const r = await cgGet(`/networks/solana/trending_pools?page=1`, { ...opts, baseOverride: GT_BASE, noAuth: true });
  if (!r.ok) return r;
  return { ...r, value: (r.data?.data ?? []).slice(0, 8).map((p) => ({
    name: p.attributes?.name ?? null, reserveUsd: num(p.attributes?.reserve_in_usd),
    volume24hUsd: num(p.attributes?.volume_usd?.h24), priceChange24h: num(p.attributes?.price_change_percentage?.h24),
    createdAt: p.attributes?.pool_created_at ?? null,
  }))};
}
