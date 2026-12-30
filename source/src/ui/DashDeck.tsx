import { memo, useState } from "react";
import { PAIR_FALLBACK_SYMBOL, PAIR_TOKEN } from "../zora/config";
import { usd, useMarket } from "../zora/market";

const FEATURES = [
  ["create", "🪙", "Coin Forge", "Upload a logo, pin it, and launch a Zora coin with its dev buy in one transaction."],
  ["engine", "⚙", "Cycle Terminal", "PancakeSwap V3 cycle engine with cost review and a no-wallet simulation."],
  ["launches", "🛰", "Launch Board", "Every coin launched here, with chart and explorer links."],
  ["tools", "🛡", "Toolbox", "Revoke approvals, inspect any coin, convert amounts."],
] as const;

/** Lower half of the dashboard. */
function DashDeck() {
  const m = useMarket();
  const [chart, setChart] = useState(false);
  const [copied, setCopied] = useState(false);
  const sym = m.pair?.symbol ?? PAIR_FALLBACK_SYMBOL;

  return (
    <div className="deck">
      <div className="features">
        {FEATURES.map(([page, icon, title, text]) => (
          <button type="button" key={page} className="card glass feature tilt" data-page={page}>
            <span className="f-icon">{icon}</span>
            <b>{title}</b>
            <span>{text}</span>
            <em>Open →</em>
          </button>
        ))}
      </div>

      <div className="card glass pair-panel">
        <div className="pair-head">
          <div>
            <small>Paired token for every launch</small>
            <h2>{sym}</h2>
            <code>{PAIR_TOKEN}</code>
          </div>
          <div className="pair-price">
            <b>{usd(m.pair?.price)}</b>
            {m.pair && <em className={m.pair.change >= 0 ? "up" : "down"}>{m.pair.change >= 0 ? "+" : ""}{m.pair.change.toFixed(2)}% · 24h</em>}
          </div>
        </div>
        <div className="post-stats">
          <div><label>Liquidity</label><b>{usd(m.pair?.liquidity)}</b></div>
          <div><label>24h volume</label><b>{usd(m.pair?.volume)}</b></div>
          <div><label>Market cap</label><b>{m.pair ? usd(m.pair.price * 1e9) : "—"}</b></div>
        </div>
        {m.pair && m.pair.liquidity < 5000 && <p className="warnline">⚠ Thin liquidity: the price and any dollar estimate can move a lot on small trades.</p>}
        <div className="links">
          <button type="button" onClick={() => { void navigator.clipboard.writeText(PAIR_TOKEN); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied ✓" : "Copy address"}</button>
          <button type="button" onClick={() => setChart(!chart)} disabled={!m.pair}>{chart ? "Hide chart" : "Show live chart"}</button>
          <a href={`https://zora.co/coin/base:${PAIR_TOKEN}`} target="_blank" rel="noreferrer">Zora ↗</a>
          <a href={`https://basescan.org/token/${PAIR_TOKEN}`} target="_blank" rel="noreferrer">BaseScan ↗</a>
        </div>
        {chart && m.pair && <iframe className="dexframe" title={`${sym} chart`} src={`https://dexscreener.com/base/${m.pair.pair}?embed=1&theme=dark&info=0&trades=0`} />}
      </div>
    </div>
  );
}

export default memo(DashDeck);
