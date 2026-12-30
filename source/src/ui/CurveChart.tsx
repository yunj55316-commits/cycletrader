import { useState } from "react";
import type { Point } from "../launch/base/curve";
import { TOTAL_SUPPLY } from "../launch/base/curve";
import { num } from "../launch/market";

const W = 320;
const H = 150;

/** Price (log scale) against coins sold from the pool. */
export default function CurveChart({ curve, buy, unit }: { curve: Point[]; buy: number; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  // the final tail runs to the maximum tick, so stop the chart at 95% sold
  const points = curve.filter((p) => p.sold <= TOTAL_SUPPLY * 0.95);
  if (points.length < 2) return null;
  const maxSold = points[points.length - 1].sold;
  const lo = Math.log(points[0].price);
  const hi = Math.log(points[points.length - 1].price);
  const x = (s: number) => (s / maxSold) * W;
  const y = (p: number) => H - 6 - ((Math.log(p) - lo) / (hi - lo || 1)) * (H - 16);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.sold).toFixed(1)},${y(p.price).toFixed(1)}`).join("");
  const at = hover === null ? null : points.reduce((best, p) => (Math.abs(x(p.sold) - hover) < Math.abs(x(best.sold) - hover) ? p : best));

  return (
    <div className="curve">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Launch price curve"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setHover(((e.clientX - r.left) / r.width) * W);
        }}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="curveFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff1fb4" stopOpacity=".55" />
            <stop offset="1" stopColor="#00f0ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1="0" x2={W} y1={H * g} y2={H * g} className="grid" />)}
        <path d={`${line}L${W},${H}L0,${H}Z`} fill="url(#curveFill)" />
        <path d={line} className="line" />
        {buy > 0 && buy < maxSold && <line x1={x(buy)} x2={x(buy)} y1="0" y2={H} className="mark" />}
        {at && <circle cx={x(at.sold)} cy={y(at.price)} r="4" className="dot-at" />}
      </svg>
      <p className="fine">
        {at
          ? `${num(at.sold)} sold · ${at.price.toPrecision(3)} ${unit} · ${num(at.paid)} ${unit} spent in total`
          : buy > 0 ? "Yellow line: where your dev buy ends. Hover to inspect." : "Hover to inspect price and cost."}
      </p>
    </div>
  );
}
