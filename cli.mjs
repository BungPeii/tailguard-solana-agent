#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { scanToken } from "./src/agent.mjs";
import { diffAlerts, fmt, fmtPct } from "./src/score.mjs";

try {
  for (const line of (await readFile(new URL(".env", import.meta.url), "utf8")).split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch { /* keyless mode */ }

const [cmd, address, ...rest] = process.argv.slice(2);
const asJson = rest.includes("--json");
if (!["scan", "watch"].includes(cmd) || !address) {
  console.log("Usage:\n  node cli.mjs scan <solana-token-mint> [--json]\n  node cli.mjs watch <solana-token-mint>   # rescan every 60s, print alerts");
  process.exit(cmd ? 1 : 0);
}

let prev = null;
async function once() {
  const r = await scanToken(address);
  if (!r.ok) { console.error(r.error); process.exitCode = 1; return null; }
  r.alerts = diffAlerts(prev, r);
  prev = r;
  if (asJson) { console.log(JSON.stringify(r, null, 2)); return r; }
  const f = r.facts;
  console.log(`\n🛡️  TailGuard — ${f.name ?? "Unknown token"}${f.symbol ? ` ($${f.symbol})` : ""}`);
  console.log(`   ${f.address}`);
  console.log(`   Verdict: ${r.score.verdict} · Score ${r.score.score ?? "—"}/100 · Confidence ${r.score.confidence}% · CoinGecko plan: ${r.plan}`);
  console.log(`   Price $${fmt(f.priceUsd)} (${fmtPct(f.change24h)} 24h) · Liquidity $${fmt(f.totalReserveUsd)} · Volume 24h $${fmt(f.volume24hUsd)}`);
  for (const x of r.score.factors) console.log(`   - ${x.label}: ${x.score === null ? "no data" : `${x.score}/100`} — ${x.detail}`);
  console.log("\n   Memo:");
  for (const line of r.memo) console.log(`   ${line}`);
  if (r.alerts.length) { console.log("\n   🚨 Alerts since last scan:"); for (const a of r.alerts) console.log(`   [${a.level}] ${a.text}`); }
  if (r.unknowns.length) { console.log("\n   Unknowns (not invented):"); for (const u of r.unknowns) console.log(`   - ${u}`); }
  console.log("\n   Sources:");
  for (const s of r.sources) console.log(`   ${s.ok ? "✓" : "✗"} ${s.label} — ${s.endpoint}${s.ok ? "" : ` (${s.error})`}`);
  console.log("\n   Data powered by CoinGecko API. Scores are TailGuard's own model, not CoinGecko fields.");
  return r;
}

await once();
if (cmd === "watch") { console.log("\nWatching — rescanning every 60s. Ctrl+C to stop."); setInterval(once, 60_000); }
