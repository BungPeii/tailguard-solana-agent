# TailGuard 🛡️ — Solana Long-Tail Guardian Agent

**Paste any Solana token mint. TailGuard cross-checks CoinGecko onchain data against Solana RPC ground truth, scores the risk with reasons, explains the move vs SOL/BTC, and keeps watching for liquidity drains.**

Built from scratch during the **Superteam × CoinGecko "Long Tail" hackathon (1–15 Dec 2026), AI Agents track**. Read-only by design: it never signs transactions and never holds keys.

![TailGuard verdict](assets/screenshot-verdict.svg)
![TailGuard factors and memo](assets/screenshot-factors.svg)
![TailGuard CLI](assets/screenshot-cli.svg)

## Why it exists

Solana's long tail is where people get rugged: thin pools, live mint authority, 80% of supply in ten wallets, wash-traded volume. The data to spot all of that exists in CoinGecko's onchain API — but nobody checks six endpoints before aping. TailGuard is the agent that does, in one scan, with every figure traceable to its source endpoint. If a source is unavailable it says so and lowers its confidence instead of inventing numbers.

## What the agent does

1. **Plans** — validates the mint, picks sources based on the configured CoinGecko plan.
2. **Gathers** — CoinGecko token info (GT Score, holders, authorities), token + top pools (liquidity, volume), onchain spot price, SOL/BTC benchmarks; Solana RPC mint account + largest token accounts as ground truth.
3. **Scores** — explainable 0–100 guardian score across liquidity depth, volume/liquidity turnover (wash-trade smell test), mint & freeze authority, top-10 concentration, holder base and GT Score. Missing inputs reduce *data confidence*, never get filled in.
4. **Explains** — a grounded memo: verdict, price/market cap/volume, "why did it move" vs SOL and BTC, deepest pool, authority status, weakest signals.
5. **Watches** — rescan every 60s; alerts on liquidity drops ≥20%, score collapses, ±25% price moves, or authorities appearing.
6. **Serves other agents** — an MCP stdio server (`scan_solana_token`) so any MCP-capable agent can guardian-check a token before it trades or recommends it.

## Run it (zero dependencies, Node ≥ 18)

```bash
git clone <this-repo> && cd tailguard
cp .env.example .env        # add your COINGECKO_API_KEY (see below)
npm start                   # web UI + API on http://localhost:4173
npm test                    # 6 offline tests: scoring, alerts, validation
node cli.mjs scan DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263        # BONK
node cli.mjs watch EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm       # dogwifhat, 60s rescans
node mcp.mjs                # MCP server over stdio
```

No build step, no `npm install` — a judge can run it from this README in under a minute.

## How CoinGecko API is used

Primary source whenever `COINGECKO_API_KEY` is set (hackathon Analyst key = Pro plan key, header `x-cg-pro-api-key`, base `https://pro-api.coingecko.com/api/v3`):

| Purpose | Endpoint |
|---|---|
| Token identity, GT Score, mint/freeze authority, holders | `/onchain/networks/solana/tokens/{address}/info` |
| Market data + top pools (reserve, volume) | `/onchain/networks/solana/tokens/{address}?include=top_pools` |
| Spot price / 24h change / volume / market cap by mint | `/onchain/simple/networks/solana/token_price/{address}` |
| SOL/BTC benchmarks for move attribution | `/simple/price?ids=solana,bitcoin` |
| Trending Solana pools scout feed | `/onchain/networks/solana/trending_pools` |
| Listed-coin fallback by contract | `/coins/solana/contract/{address}` |

**Keyless behaviour (honest fallback):** CoinGecko onchain endpoints require a key. Until one is configured, TailGuard falls back to the public GeckoTerminal API (CoinGecko's onchain data product, same dataset) plus keyless CoinGecko endpoints, and **labels every fallback source in the UI, CLI and memo**. The moment a key is added, the CoinGecko API becomes the source and the fallbacks disappear. Scores and verdicts are TailGuard's own model, not CoinGecko fields — this is stated in the UI.

Data powered by CoinGecko API, attributed in the UI and CLI output.

## How Solana is used

- **Solana RPC ground truth** (`getAccountInfo` jsonParsed on the mint): mint authority, freeze authority, supply, decimals — cross-checked against CoinGecko's token info, RPC wins on conflict.
- **`getTokenLargestAccounts`** for concentration when holder distribution is unavailable (with the caveat, shown to the user, that pool vaults inflate it).
- Public mainnet RPC with fallbacks; `SOLANA_RPC_URL` override supported. Read-only — no wallet connection, no signing, ever.

## Architecture

```
public/index.html   Web UI (verdict, factors, memo, agent trace, watch mode, trending pools)
server.mjs          Zero-dep HTTP server: /api/scan, /api/trending, /api/health, alert diffing
cli.mjs             scan / watch commands for humans and scripts
mcp.mjs             MCP stdio server for other agents
src/agent.mjs       Agent loop: plan → gather → score → grounded memo + source ledger
src/coingecko.mjs   CoinGecko API client (+ labelled GeckoTerminal fallback)
src/solana.mjs      Solana RPC reads + address validation
src/score.mjs       Explainable scoring model + watch-mode alert diffing
test/               Offline tests (node --test)
docs/               Demo video script + submission copy
```

## Verified live (11 Dec 2026, keyless fallback mode)

- **dogwifhat ($WIF)** — GUARDIAN PASS 86/100 at 100% confidence: $2.31M pool reserve, 264,978 holders, top-10 45.0%, GT Score 78.1, both authorities renounced (RPC-confirmed).
- **Bonk ($BONK)** — GUARDIAN PASS 83/100 at 100% confidence: $1.30M reserve, 1,015,336 holders, top-10 40.4%, GT Score 58.9.
- Move attribution example: BONK −2.06% vs SOL −5.48% → "outperforming SOL by 3.4 pts, a token-specific move."

## Roadmap

- Telegram/Discord alert delivery for watch mode
- New-pool scout screening (megafilter) feeding the same guardian score
- Wallet mode: guardian-scan every holding in a Solana wallet
- Squads treasury policy checks

## Disclaimer

TailGuard is a data summary tool, not financial advice. It never signs transactions or custodies funds.

MIT License.
