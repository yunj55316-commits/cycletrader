// Off-chain mirror of Zora's Doppler multicurve, used for the chart and the dev-buy estimate.
// The exact amount always comes from simulating the real launch call.

export const TICK_SPACING = 200;
export const TOTAL_SUPPLY = 1_000_000_000;
export const CREATOR_SUPPLY = 10_000_000;
export const MARKET_SUPPLY = TOTAL_SUPPLY - CREATOR_SUPPLY;

/** Tick offsets from the start price, the same shape Zora uses for content coins. */
export const CURVES = [
  { from: 0, to: 14000, positions: 11, share: "0.05" },
  { from: 12000, to: 21000, positions: 11, share: "0.125" },
  { from: 18000, to: 21000, positions: 11, share: "0.2" },
] as const;

const MAX_TICK = 887200;
const LN = Math.log(1.0001);

export const priceToTick = (price: number) => Math.round(Math.log(price) / LN / TICK_SPACING) * TICK_SPACING;
export const tickToPrice = (tick: number) => Math.exp(tick * LN);
const sqrtAt = (tick: number) => Math.exp((tick * LN) / 2);

type Position = { lo: number; hi: number; L: number };

function positions(start: number): Position[] {
  const out: Position[] = [];
  let sold = 0;
  const add = (lo: number, hi: number, coins: number) => {
    out.push({ lo, hi, L: coins / (1 / sqrtAt(lo) - 1 / sqrtAt(hi)) });
  };
  for (const c of CURVES) {
    const supply = MARKET_SUPPLY * Number(c.share);
    const far = start + c.to;
    for (let i = 0; i < c.positions; i++) {
      const raw = start + c.from + Math.floor((i * (c.to - c.from)) / c.positions);
      const lo = Math.floor(raw / TICK_SPACING) * TICK_SPACING;
      if (lo !== far) add(lo, far, supply / c.positions);
    }
    sold += supply;
  }
  add(start + CURVES[CURVES.length - 1].to, MAX_TICK, MARKET_SUPPLY - sold);
  return out;
}

export type Point = { sold: number; price: number; paid: number };

/** Walks the curve upwards. `spend` is in the paired token, before the 1% pool fee. */
export function walk(start: number, spend = Infinity): { coins: number; endPrice: number; points: Point[] } {
  const pos = positions(start);
  const edges = [...new Set(pos.flatMap((p) => [p.lo, p.hi]))].sort((a, b) => a - b);
  let budget = spend * 0.99;
  let coins = 0;
  let paid = 0;
  let endPrice = tickToPrice(start);
  const points: Point[] = [{ sold: 0, price: endPrice, paid: 0 }];
  for (let i = 0; i < edges.length - 1 && budget > 0; i++) {
    const a = edges[i];
    const b = edges[i + 1];
    const L = pos.reduce((sum, p) => (p.lo <= a && p.hi >= b ? sum + p.L : sum), 0);
    if (!L) continue;
    const sa = sqrtAt(a);
    let sb = sqrtAt(b);
    const need = L * (sb - sa);
    if (need >= budget) sb = sa + budget / L;
    const used = Math.min(need, budget);
    coins += L * (1 / sa - 1 / sb);
    paid += used;
    budget -= used;
    endPrice = sb * sb;
    points.push({ sold: coins, price: endPrice, paid: paid / 0.99 });
  }
  return { coins, endPrice, points };
}
