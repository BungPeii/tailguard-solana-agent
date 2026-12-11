#!/usr/bin/env node
// Minimal MCP stdio server: lets any MCP-capable agent call TailGuard as a tool
// before it touches a Solana long-tail token. Read-only; never signs.
import { createInterface } from "node:readline";
import { readFile } from "node:fs/promises";
import { scanToken } from "./src/agent.mjs";

try {
  for (const line of (await readFile(new URL(".env", import.meta.url), "utf8")).split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch { /* keyless mode */ }

const tools = [{
  name: "scan_solana_token",
  description: "Guardian-scan a Solana token mint with CoinGecko onchain data + Solana RPC: price, liquidity, mint/freeze authority, holder concentration, explainable risk score and a grounded memo with sources. Use before buying, swapping or recommending any long-tail Solana token.",
  inputSchema: { type: "object", properties: { address: { type: "string", description: "Solana token mint address (base58)" } }, required: ["address"] },
}];

const send = (obj) => process.stdout.write(JSON.stringify(obj) + "\n");
for await (const line of createInterface({ input: process.stdin })) {
  if (!line.trim()) continue;
  let msg; try { msg = JSON.parse(line); } catch { continue; }
  const { id, method, params } = msg;
  if (method === "initialize") send({ jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "tailguard", version: "1.0.0" } } });
  else if (method === "tools/list") send({ jsonrpc: "2.0", id, result: { tools } });
  else if (method === "tools/call" && params?.name === "scan_solana_token") {
    const r = await scanToken(params.arguments?.address || "");
    send({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(r, null, 2) }], isError: !r.ok } });
  } else if (id !== undefined) send({ jsonrpc: "2.0", id, error: { code: -32601, message: `method not found: ${method}` } });
}
