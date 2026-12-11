import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { scanToken } from "./src/agent.mjs";
import { trendingPools, trendingPoolsFallback } from "./src/coingecko.mjs";
import { chainStatus } from "./src/solana.mjs";
import { diffAlerts } from "./src/score.mjs";

// Tiny .env loader (no dependencies). Real environment variables win.
try {
  for (const line of (await readFile(new URL(".env", import.meta.url), "utf8")).split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch { /* no .env — keyless mode */ }

const port = Number(process.env.PORT || 4173);
const lastScans = new Map(); // address -> previous scan, for alert diffing
const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  try {
    if (url.pathname === "/" || url.pathname === "/index.html") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(await readFile(new URL("public/index.html", import.meta.url)));
    }
    if (url.pathname === "/api/health") return json(res, 200, { ok: true, solana: await chainStatus(), coingeckoPlan: process.env.COINGECKO_API_KEY ? "pro" : process.env.COINGECKO_DEMO_KEY ? "demo" : "keyless" });
    if (url.pathname === "/api/scan") {
      const address = url.searchParams.get("address") || "";
      const result = await scanToken(address);
      if (!result.ok) return json(res, 400, result);
      result.alerts = diffAlerts(lastScans.get(address), result);
      lastScans.set(address, result);
      return json(res, 200, result);
    }
    if (url.pathname === "/api/trending") {
      let r = await trendingPools();
      if (!r.ok) r = await trendingPoolsFallback();
      return json(res, r.ok ? 200 : 502, r.ok ? { ok: true, pools: r.value, endpoint: r.endpoint, plan: r.plan } : { ok: false, error: r.error, endpoint: r.endpoint });
    }
    return json(res, 404, { ok: false, error: "not found" });
  } catch (e) { return json(res, 500, { ok: false, error: String(e.message || e) }); }
}).listen(port, () => console.log(`TailGuard agent listening on http://localhost:${port}`));
