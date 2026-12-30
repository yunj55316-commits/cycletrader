import type { Shot } from "../scene/SceneEngine";

export type CutData = {
  type: Shot | "pulse" | "start"; sym?: string; quote?: string; n?: number; cycles?: number; amount?: string; limit?: string;
  tx?: string; sim?: boolean; price?: string; liquidity?: string; routerOk?: boolean; token?: string; message?: string;
};
export type Cut = { shot: Shot; dur: number; chapter: string; title: string; line: string; boxes: [string, string][] };

const short = (h = "") => (h ? `${h.slice(0, 8)}…${h.slice(-6)}` : "—");

export function buildCut(d: CutData): Cut {
  const n = `${d.n ?? 1} / ${d.cycles ?? 1}`;
  const pair = `${d.sym ?? "TOKEN"} / ${d.quote ?? "QUOTE"}`;
  switch (d.type as Shot) {
    case "intro": return { shot: "intro", dur: 4, chapter: "PROLOGUE", title: "THE REACTOR AWAKENS", line: "Welcome, operator. Scene engine online. Load a pool when you are ready — your key never leaves this tab.", boxes: [["Network", "Base"], ["Venue", "PancakeSwap V3"], ["Keys", "Local only"]] };
    case "load": return { shot: "load", dur: 5, chapter: "CHAPTER 1", title: "POOL LOCKED ON", line: d.routerOk ? "Telemetry received. The router matches the pool factory." : "Warning. The router does not match this pool's factory. Start stays locked.", boxes: [["Pair", pair], ["Price", d.price ?? "—"], ["Liquidity", d.liquidity ?? "—"], ["Router", d.routerOk ? "Verified" : "Mismatch"]] };
    case "approve": return { shot: "approve", dur: 3.5, chapter: "INTERLUDE", title: "ACCESS GRANT", line: "Sending a token approval to the router. This allowance is unlimited until you revoke it.", boxes: [["Token", short(d.token)], ["Allowance", "Unlimited"]] };
    case "buy": return { shot: "buy", dur: 4.5, chapter: `CYCLE ${n}`, title: "BUY DISPATCHED", line: `Cargo leaving the ${d.quote} gate. Waiting for the chain to confirm.`, boxes: [["Amount", `${d.amount} ${d.sym}`], ["Max spend", `${d.limit} ${d.quote}`], ["Tx", short(d.tx)]] };
    case "sell": return { shot: "sell", dur: 4.5, chapter: `CYCLE ${n}`, title: "SELL DISPATCHED", line: "Return leg in flight. Waiting for the chain to confirm.", boxes: [["Amount", `${d.amount} ${d.sym}`], ["Min receive", `${d.limit} ${d.quote}`], ["Tx", short(d.tx)]] };
    case "cycle": return { shot: "cycle", dur: 3.5, chapter: `CYCLE ${n}`, title: "CYCLE SEALED", line: "Both legs confirmed. A new block drops into the vault.", boxes: [["Completed", n], ["Pair", pair]] };
    case "done": return { shot: "done", dur: 6, chapter: "FINALE", title: "RUN COMPLETE", line: "All cycles finished. Check Analytics for the record.", boxes: [["Cycles", String(d.cycles)], ["Pair", pair]] };
    case "stopped": return { shot: "stopped", dur: 4, chapter: "FINALE", title: "ENGINE HALTED", line: "Stopped on your command.", boxes: [["Pair", pair]] };
    case "launch": return { shot: "launch", dur: 8, chapter: "LIFT-OFF", title: `$${d.sym ?? "COIN"} IS LIVE`, line: "The launch transaction is confirmed. Your coin is trading on Base.", boxes: [["Coin", short(d.message)], ["Paired with", d.quote ?? "—"], ["Dev buy received", d.amount ?? "0"]] };
    default: return { shot: "error", dur: 7, chapter: "ALERT", title: "SYSTEM FAULT", line: d.message ?? "Unknown error", boxes: [["Action", "Check console and balances"]] };
  }
}
