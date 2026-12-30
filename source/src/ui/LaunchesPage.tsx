import { memo, useCallback, useEffect, useState } from "react";
import { boardLaunches, gateway, localLaunches, type Launch } from "../launch/history";
import { num } from "../launch/market";
import { NETWORKS } from "../launch/networks";
import ChainLogo from "./ChainLogo";
import type { NetworkId } from "../launch/types";

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

function LaunchesPage() {
  const [mine, setMine] = useState<Launch[]>([]);
  const [board, setBoard] = useState<Launch[] | null>(null);
  const [tab, setTab] = useState<"mine" | "board">("mine");
  const [query, setQuery] = useState("");
  const [chain, setChain] = useState<NetworkId | "all">("all");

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
  const rows = (tab === "board" && board ? board : mine).filter((l) => chain === "all" || (l.network ?? "base") === chain).filter((l) => !q || `${l.name} ${l.symbol} ${l.coin}`.toLowerCase().includes(q));

  return (
    <section className="page" id="page-launches">
      <div className="page-head row">
        <div>
          <h1>Launch <span className="grad">Board</span></h1>
          <p>Coins forged here, on every network.</p>
        </div>
        <button className="btn btn-primary fit" data-page="create">＋ Forge a coin</button>
      </div>

      <div className="board-tools">
        <div className="pick">
          <button className={tab === "mine" ? "on" : ""} onClick={() => setTab("mine")}>This browser ({mine.length})</button>
          {board && <button className={tab === "board" ? "on" : ""} onClick={() => setTab("board")}>Everyone ({board.length})</button>}
          <button onClick={load}>↻ Refresh</button>
        </div>
        <div className="pick">
          {(["all", ...Object.keys(NETWORKS)] as (NetworkId | "all")[]).map((n) => (
            <button key={n} className={chain === n ? "on" : ""} onClick={() => setChain(n)}>{n === "all" ? "All chains" : NETWORKS[n].chain}</button>
          ))}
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
                <div><b>{l.name}</b><em><ChainLogo id={l.network ?? "base"} />${l.symbol} · {NETWORKS[l.network ?? "base"].chain}</em><small>{new Date(l.at).toLocaleString()}</small></div>
              </div>
              <dl>
                <dt>Coin</dt><dd>{short(l.coin)}</dd>
                <dt>Creator</dt><dd>{short(l.creator)}</dd>
                {l.startPrice && <><dt>Opening</dt><dd>{l.startPrice}</dd></>}
                {Number(l.devBuy) > 0 && <><dt>Dev buy</dt><dd>{l.devBuy} → {num(Number(l.bought))}</dd></>}
              </dl>
              <div className="links">
                <button onClick={() => void navigator.clipboard.writeText(l.coin)}>Copy</button>
                {NETWORKS[l.network ?? "base"].links(l.coin).map(([label, href]) => <a key={label} href={href} target="_blank" rel="noreferrer">{label} ↗</a>)}
                <a href={NETWORKS[l.network ?? "base"].tx(l.tx)} target="_blank" rel="noreferrer">Tx ↗</a>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default memo(LaunchesPage);
