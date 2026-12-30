import { memo } from "react";
import { num, usd, useMarket, type Quote } from "../zora/market";

function Item({ label, q }: { label: string; q?: Quote }) {
  return (
    <span className="tk">
      <b>{label}</b>
      {usd(q?.price)}
      {q && <em className={q.change >= 0 ? "up" : "down"}>{q.change >= 0 ? "▲" : "▼"} {Math.abs(q.change).toFixed(2)}%</em>}
    </span>
  );
}

function Ticker() {
  const m = useMarket();
  const items = (
    <>
      <Item label="ETH" q={m.eth} />
      <Item label="ZORA" q={m.zora} />
      <Item label={m.pair?.symbol ?? "PAIR"} q={m.pair} />
      <span className="tk"><b>BLOCK</b>{m.block?.toLocaleString("en-US") ?? "—"}</span>
      <span className="tk"><b>GAS</b>{m.gwei === undefined ? "—" : `${num(m.gwei)} gwei`}</span>
      <span className="tk"><b>24H VOL</b>{usd(m.pair?.volume)}</span>
      <span className="tk"><b>NETWORK</b><i className="live" />Base mainnet</span>
    </>
  );
  return (
    <div className="ticker" aria-label="Live market data">
      <div className="ticker-run">
        <div>{items}</div>
        <div aria-hidden="true">{items}</div>
      </div>
    </div>
  );
}

export default memo(Ticker);
