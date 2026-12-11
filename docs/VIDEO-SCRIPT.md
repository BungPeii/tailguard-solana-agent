# TailGuard demo video script (≤3 minutes)

Format: screen recording of the web UI + CLI. Voiceover in English. Upload to YouTube/Loom/X, link viewable by anyone. A silent captioned cut (`assets/tailguard-demo.mp4`) is included as a fallback/upload-ready version.

| Time | On screen | Voiceover |
|---|---|---|
| 0:00–0:15 | Title / UI hero | "Solana's long tail is where people get rugged — thin pools, live mint authority, ten wallets holding everything. TailGuard is the agent that checks before you ape." |
| 0:15–0:40 | Paste WIF mint, click scan, agent trace fills in | "Paste any token mint. The agent plans, then gathers CoinGecko onchain data — token info, pools, spot price — and cross-checks mint and freeze authority against Solana RPC ground truth." |
| 0:40–1:10 | Verdict card: 86/100 GUARDIAN PASS | "dogwifhat: 86 out of 100, guardian pass, 100% data confidence. Two point three million in pool reserve, 265 thousand holders, both authorities renounced — RPC-confirmed." |
| 1:10–1:40 | Factor bars + memo | "Every factor explains itself, and the memo answers why it moved: WIF down 3.3% while SOL fell 5.6 — mostly riding the market. Every figure cites its source endpoint. Missing data lowers confidence; it is never invented." |
| 1:40–2:05 | Scan BONK via CLI | "Same agent in the terminal. BONK scores 83 — and here it spots a token-specific move, outperforming SOL by 3.4 points." |
| 2:05–2:30 | Watch mode toggle + trending pools | "Turn on watch mode and TailGuard rescans every minute, alerting on liquidity drains, score collapses and authorities appearing. The trending-pools scout feed keeps new long-tail pools in view." |
| 2:30–2:50 | MCP config snippet | "Other agents can call TailGuard over MCP before they trade. Read-only, zero dependencies, runs from the README in under a minute." |
| 2:50–3:00 | Logo / repo link | "TailGuard — a guardian for Solana's long tail, powered by CoinGecko API data." |

Recording checklist:
- [ ] `.env` contains the hackathon `COINGECKO_API_KEY` so the UI shows plan "pro" (not keyless fallback)
- [ ] No API key visible anywhere on screen
- [ ] Scans pre-run once so numbers load fast; keep the agent trace visible
- [ ] End card: GitHub repo URL + "Data powered by CoinGecko API"
