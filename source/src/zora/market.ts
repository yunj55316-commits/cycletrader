import { useEffect, useState } from "react";
import { ethers } from "ethers";
import { PAIR_TOKEN, ZORA_TOKEN } from "./config";
import { readProvider } from "./wallet";

export type Quote = { symbol: string; price: number; change: number; volume: number; liquidity: number; pair: string };
export type Market = { eth?: Quote; zora?: Quote; pair?: Quote; block?: number; gwei?: number; updated: number };

const WETH = "0x4200000000000000000000000000000000000006";

type DexPair = {
  chainId: string;
  pairAddress: string;
  baseToken: { address: string; symbol: string };
  priceUsd?: string;
  priceChange?: { h24?: number };
  volume?: { h24?: number };
  liquidity?: { usd?: number };
};

/** The deepest Base pool decides the price, so dust pools cannot distort it. */
export async function fetchQuote(token: string): Promise<Quote | undefined> {
  const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${token}`);
  if (!res.ok) return;
  const { pairs } = (await res.json()) as { pairs: DexPair[] | null };
  const best = (pairs ?? [])
    .filter((p) => p.chainId === "base" && p.baseToken.address.toLowerCase() === token.toLowerCase() && p.priceUsd)
    .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0];
  if (!best) return;
  return {
    symbol: best.baseToken.symbol,
    price: Number(best.priceUsd),
    change: best.priceChange?.h24 ?? 0,
    volume: best.volume?.h24 ?? 0,
    liquidity: best.liquidity?.usd ?? 0,
    pair: best.pairAddress,
  };
}

// One shared poller, however many components are listening.
let state: Market = { updated: 0 };
const listeners = new Set<(m: Market) => void>();
let timer = 0;

async function refresh() {
  if (document.hidden) return;
  const provider = readProvider();
  const [eth, zora, pair, block, gas] = await Promise.allSettled([
    fetchQuote(WETH),
    fetchQuote(ZORA_TOKEN),
    fetchQuote(PAIR_TOKEN),
    provider.getBlockNumber(),
    provider.getGasPrice(),
  ]);
  const value = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : undefined);
  const price = value(gas);
  state = {
    eth: value(eth) ?? state.eth,
    zora: value(zora) ?? state.zora,
    pair: value(pair) ?? state.pair,
    block: value(block) ?? state.block,
    gwei: price ? Number(ethers.utils.formatUnits(price, "gwei")) : state.gwei,
    updated: Date.now(),
  };
  listeners.forEach((l) => l(state));
  window.dispatchEvent(new CustomEvent("ct-market", { detail: state }));
}

export function useMarket() {
  const [m, setM] = useState(state);
  useEffect(() => {
    listeners.add(setM);
    if (!timer) {
      timer = window.setInterval(() => void refresh(), 20000);
      void refresh();
    }
    return () => {
      listeners.delete(setM);
      if (!listeners.size) {
        clearInterval(timer);
        timer = 0;
      }
    };
  }, []);
  return m;
}

export function usd(n: number | undefined) {
  if (n === undefined || !isFinite(n)) return "—";
  if (n === 0) return "$0";
  if (n >= 1000) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (n >= 1) return "$" + n.toFixed(2);
  return "$" + n.toLocaleString("en-US", { maximumSignificantDigits: 3 });
}

export function num(n: number) {
  if (!isFinite(n)) return "—";
  if (n !== 0 && Math.abs(n) < 0.001) return n.toLocaleString("en-US", { maximumSignificantDigits: 4 });
  return n.toLocaleString("en-US", { notation: Math.abs(n) >= 1e6 ? "compact" : "standard", maximumFractionDigits: 2 });
}
