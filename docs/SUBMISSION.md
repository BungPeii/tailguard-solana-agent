# Superteam Earn submission copy — Long Tail: AI Agents with Coingecko Data

Listing: https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/
Deadline: 15 Dec 2026 23:59 UTC = 16 Dec 2026 06:59 WIB. Results 22 Dec 2026.

## Project name
TailGuard — Solana Long-Tail Guardian Agent

## One-liner
Paste any Solana token mint: TailGuard cross-checks CoinGecko onchain data against Solana RPC ground truth, scores rug risk with reasons, explains the move vs SOL/BTC, and watches for liquidity drains. Read-only, MCP-ready.

## Description (paste-ready)
TailGuard is an autonomous guardian agent for Solana's long tail, built from scratch during the Long Tail hackathon. Give it a token mint and it plans its own investigation: CoinGecko token info (GT Score, holders, authorities), token + top pools (liquidity, volume), onchain spot price and SOL/BTC benchmarks, cross-checked against Solana RPC mint account and largest token accounts. It returns an explainable 0–100 guardian score (liquidity depth, volume/liquidity wash-trade test, mint & freeze authority, top-10 concentration, holder base, GT Score), a grounded memo that answers "why did it move?" versus SOL/BTC, and a full source ledger — every figure cites its endpoint, and missing data lowers confidence instead of being invented. Watch mode rescans every 60 seconds and alerts on liquidity drops, score collapses and authorities appearing. Other agents can call it over MCP (`scan_solana_token`) before trading. Zero dependencies; a judge can run it from the README in under a minute.

Verified live 11 Dec 2026: dogwifhat GUARDIAN PASS 86/100 at 100% confidence ($2.31M reserve, 264,978 holders, authorities renounced); Bonk 83/100 ($1.30M reserve, 1,015,336 holders).

## How Coingecko API is used
Primary data source with COINGECKO_API_KEY (Pro/Analyst): /onchain/networks/solana/tokens/{address}/info, /onchain/networks/solana/tokens/{address}?include=top_pools, /onchain/simple/networks/solana/token_price/{address}, /simple/price benchmarks, /onchain/networks/solana/trending_pools, /coins/solana/contract/{address} fallback. Keyless fallback to GeckoTerminal public API (CoinGecko onchain data) is labelled in-product until a key is configured.

## How Solana is used
Solana mainnet RPC ground truth: getAccountInfo (jsonParsed mint — mint/freeze authority, supply, decimals) and getTokenLargestAccounts for concentration, cross-checked against CoinGecko. Read-only; never signs.

## Links to fill before submit
- Live demo / repo: <GITHUB_REPO_URL>
- Demo video (≤3 min, public link): <VIDEO_URL>
- X post tagging @coingecko_api and @superteam: <X_POST_URL>

## Pre-submit checklist
- [ ] Claim free Analyst API key via access form BEFORE 12 Dec 2026 23:59 UTC (13 Dec 06:59 WIB): https://tally.so/r/4arjxO (asks for Earn profile + email)
- [ ] Put key in local .env only — never commit it; verify repo has no keys (secret scan)
- [ ] Public GitHub repo with README, .env.example, screenshots, attribution
- [ ] Demo video uploaded, link viewable by anyone
- [ ] Build-in-public X post tagging @coingecko_api @superteam
- [ ] Submit on the AI Agents listing before 16 Dec 2026 06:59 WIB; one project, one track
