import { memo, useCallback, useEffect, useState } from "react";
import { boardLaunches, gateway, localLaunches, type Launch } from "../zora/history";
import { num } from "../zora/market";

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

function LaunchesPage() {
  const [mine, setMine] = useState<Launch[]>([]);
  const [board, setBoard] = useState<Launch[] | null>(null);
  const [tab, setTab] = useState<"mine" | "board">("mine");
  const [query, setQuery] = useState("");

  const load = useCallback(() => {
    setMine(localLaunches());
    void boardLaunches().then(setBoard);
  }, []);

  useEffect(() => {
    load();
    const onPage = (e: Event) => (e as CustomEvent<string>).detail === "launches" && load();
    addEventListener("ct-launches", load);
    addEventListener("ct-page", onPage);
    return () => {
      removeEventListener("ct-launches", load);
      removeEventListener("ct-page", onPage);
    };
  }, [load]);

  const q = query.trim().toLowerCase();
  const rows = (tab === "board" && board ? board : mine).filter((l) => !q || `${l.name} ${l.symbol} ${l.coin}`.toLowerCase().includes(q));

  return (
    <section className="page" id="page-launches">
      <div className="page-head row">
        <div>
          <h1>Launch <span className="grad">Board</span></h1>
          <p>Coins forged here. Board entries are checked against the launch transaction on Base.</p>
        </div>
        <button className="btn btn-primary fit" data-page="create">＋ Forge a coin</button>
      </div>

      <div className="board-tools">
        <div className="pick">
          <button className={tab === "mine" ? "on" : ""} onClick={() => setTab("mine")}>This browser ({mine.length})</button>
          {board && <button className={tab === "board" ? "on" : ""} onClick={() => setTab("board")}>Everyone ({board.length})</button>}
          <button onClick={load}>↻ Refresh</button>
        </div>
        <input placeholder="Search name, ticker or address" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {!rows.length ? (
        <div className="card glass empty">
          <span>🛰</span>
          <b>{q ? "No coins match" : "No launches yet"}</b>
          <p>{q ? "Try another search." : "Your first coin will show up here."}</p>
        </div>
      ) : (
        <div className="coin-grid">
          {rows.map((l) => (
            <article key={l.coin} className="card glass coin-card tilt">
              <div className="coin-top">
                {l.image ? <img src={gateway(l.image)} alt="" loading="lazy" /> : <span className="noimg">{l.symbol.slice(0, 2)}</span>}
                <div><b>{l.name}</b><em>${l.symbol}</em><small>{new Date(l.at).toLocaleString()}</small></div>
              </div>
              <dl>
                <dt>Coin</dt><dd>{short(l.coin)}</dd>
                <dt>Creator</dt><dd>{short(l.creator)}</dd>
                {l.startPrice && <><dt>Start price</dt><dd>{l.startPrice}</dd></>}
                {Number(l.devBuy) > 0 && <><dt>Dev buy</dt><dd>{l.devBuy} → {num(Number(l.bought))}</dd></>}
              </dl>
              <div className="links">
                <button onClick={() => void navigator.clipboard.writeText(l.coin)}>Copy</button>
                <a href={`https://zora.co/coin/base:${l.coin}`} target="_blank" rel="noreferrer">Zora ↗</a>
                <a href={`https://dexscreener.com/base/${l.coin}`} target="_blank" rel="noreferrer">Chart ↗</a>
                <a href={`https://basescan.org/tx/${l.tx}`} target="_blank" rel="noreferrer">Tx ↗</a>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default memo(LaunchesPage);
