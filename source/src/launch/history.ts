import type { NetworkId } from "./types";
// Coins launched from this browser, plus the shared board when a server is available.
export type Launch = {
  /** Missing on coins saved before multi-network: those are Base. */
  network?: NetworkId;
  coin: string;
  tx: string;
  name: string;
  symbol: string;
  image: string; // small data URL or ipfs:// URI
  creator: string;
  startPrice: string;
  devBuy: string;
  bought: string;
  at: number;
};

const KEY = "ct_launches";

export function localLaunches(): Launch[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]") as Launch[];
  } catch {
    return [];
  }
}

export async function saveLaunch(launch: Launch) {
  try {
    localStorage.setItem(KEY, JSON.stringify([launch, ...localLaunches()].slice(0, 50)));
  } catch {
    /* storage full or blocked: the on-chain launch is unaffected */
  }
  window.dispatchEvent(new CustomEvent("ct-launches"));
  // the static build has no server, so a failure here is fine
  try {
    await fetch("/api/launches", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tx: launch.tx }) });
    window.dispatchEvent(new CustomEvent("ct-launches"));
  } catch {
    /* offline */
  }
}

export async function boardLaunches(): Promise<Launch[] | null> {
  try {
    const res = await fetch("/api/launches", { cache: "no-store" });
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) return null;
    return ((await res.json()) as { launches: Launch[] }).launches;
  } catch {
    return null;
  }
}

export const gateway = (uri: string) => (uri.startsWith("ipfs://") ? `https://gateway.pinata.cloud/ipfs/${uri.slice(7)}` : uri);
