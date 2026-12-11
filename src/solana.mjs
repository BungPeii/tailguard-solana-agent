// Solana mainnet RPC reads (no keys, no signing — TailGuard is read-only by design).
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const isSolanaAddress = (s) => typeof s === "string" && BASE58.test(s.trim());

const RPC_FALLBACKS = ["https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com", "https://rpc.ankr.com/solana"];
async function rpc(method, params, opts = {}) {
  const urls = opts.env?.SOLANA_RPC_URL ? [opts.env.SOLANA_RPC_URL] : RPC_FALLBACKS;
  let last = { ok: false, method, error: "no RPC tried" };
  for (const url of urls) { last = await rpcOnce(url, method, params, opts); if (last.ok) return last; }
  return last;
}
async function rpcOnce(url, method, params, { fetchImpl = fetch, timeoutMs = 9000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: ctrl.signal,
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || body?.error) return { ok: false, method, error: body?.error?.message || `HTTP ${res.status}` };
    return { ok: true, method, result: body.result };
  } catch (e) {
    return { ok: false, method, error: e.name === "AbortError" ? "timeout" : String(e.message || e) };
  } finally { clearTimeout(t); }
}

export async function mintAccount(address, opts) {
  const r = await rpc("getAccountInfo", [address, { encoding: "jsonParsed" }], opts);
  if (!r.ok) return r;
  const info = r.result?.value?.data?.parsed?.info;
  if (!info) return { ok: false, method: r.method, error: "account not found or not a parsed mint" };
  return { ok: true, method: r.method, value: {
    mintAuthority: info.mintAuthority ?? null, freezeAuthority: info.freezeAuthority ?? null,
    supply: info.supply ?? null, decimals: info.decimals ?? null, isInitialized: info.isInitialized ?? null,
    ownerProgram: r.result?.value?.owner ?? null,
  }};
}

export async function largestAccounts(address, supplyRaw, opts) {
  const r = await rpc("getTokenLargestAccounts", [address], opts);
  if (!r.ok) return r;
  const rows = r.result?.value ?? [];
  const supply = supplyRaw ? Number(supplyRaw) : null;
  const share = (n) => (supply ? (rows.slice(0, n).reduce((s, x) => s + Number(x.amount || 0), 0) / supply) * 100 : null);
  return { ok: true, method: r.method, value: {
    top1Pct: share(1), top10Pct: share(10), accountsSeen: rows.length,
    note: "Largest token accounts include DEX pool vaults, so this overstates single-holder control.",
  }};
}

export async function chainStatus(opts) {
  const r = await rpc("getSlot", [], opts);
  return r.ok ? { ok: true, slot: r.result } : { ok: false, error: r.error };
}
