import { useEffect, useState } from "react";
import { isOver, type Phase, type Run } from "./runState";

const TITLES: Record<Phase, [string, string]> = {
  arming: ["REACTOR CHARGING", "Preparing the first order…"],
  approve: ["ACCESS GRANT", "Approving the router. The allowance is unlimited until revoked."],
  buy: ["BUY INBOUND", "Order sent. Waiting for the chain to confirm."],
  confirm: ["BUY LOCKED", "Confirmed. Loading the return leg."],
  sell: ["SELL OUTBOUND", "Return leg in flight. Waiting for the chain to confirm."],
  sealed: ["CYCLE SEALED", "Both legs confirmed."],
  done: ["RUN COMPLETE", "Every cycle is finished."],
  stopped: ["ENGINE HALTED", "Stopped on your command."],
  error: ["SYSTEM FAULT", "Check the console and your balances."],
};

const STEPS: [Phase, string][] = [["approve", "Approve"], ["buy", "Buy"], ["confirm", "Confirm"], ["sell", "Sell"], ["sealed", "Sealed"]];
const R = 88;
const CIRC = 2 * Math.PI * R;

const short = (h: string) => (h ? `${h.slice(0, 8)}…${h.slice(-6)}` : "—");
const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function useElapsed(run: Run) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (run.endedAt) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [run.endedAt]);
  return clock((run.endedAt || now) - run.startedAt);
}

type Props = { run: Run; minimized: boolean; onMinimize: (m: boolean) => void; onStop: () => void; onClose: () => void };

/** Full-run cutscene: stays on screen from the first order until the last cycle ends. */
export default function Theater({ run, minimized, onMinimize, onStop, onClose }: Props) {
  const elapsed = useElapsed(run);
  const over = isOver(run.phase);
  const [title, line] = TITLES[run.phase];
  const progress = run.cycles ? run.done / run.cycles : 0;
  const at = STEPS.findIndex(([p]) => p === run.phase);
  const badge = run.sim ? "SIMULATION · NOTHING IS SENT" : "LIVE · REAL TRANSACTIONS";

  if (minimized) {
    return (
      <button className={`run-dock hud ${run.phase}`} onClick={() => onMinimize(false)}>
        <span className="dock-orb" />
        <span><b>{title}</b><small>{run.done}/{run.cycles} cycles · {elapsed}</small></span>
        <em>Expand ⤢</em>
      </button>
    );
  }

  return (
    <div className={`theater ${run.phase}`} role="dialog" aria-label="Cycle run">
      <div className="fx-speed" aria-hidden="true" />
      <div className="fx-scan" aria-hidden="true" />
      <div className="fx-frame" aria-hidden="true"><i /><i /><i /><i /></div>
      <div className="fx-shock" key={`${run.phase}-${run.n}`} aria-hidden="true"><i /><i /></div>
      {(run.phase === "sealed" || run.phase === "done") && (
        <div className="fx-confetti" key={`c-${run.phase}-${run.n}`} aria-hidden="true">
          {Array.from({ length: 36 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.07}s`, rotate: `${i * 47}deg` }} />
          ))}
        </div>
      )}

      <header className="th-top">
        <span className={`th-badge ${run.sim ? "sim" : ""}`}>● {badge}</span>
        <span className="th-clock">{elapsed}</span>
        <div>
          {!over && <button className="th-stop" onClick={onStop} disabled={run.stopping}>{run.stopping ? "Stopping after this cycle…" : "■ Stop"}</button>}
          {over ? <button onClick={onClose}>Close ✕</button> : <button onClick={() => onMinimize(true)}>Console ⤡ <kbd>Esc</kbd></button>}
        </div>
      </header>

      <div className="th-stage">
        <div className="th-title" key={run.phase} aria-live="polite">
          <small>{over ? "FINALE" : `CYCLE ${run.n} OF ${run.cycles}`} · {run.sym}/{run.quote}</small>
          <h2 data-text={title}>{title}</h2>
          <p>{run.phase === "error" ? run.message : line}</p>
        </div>

        <div className="th-core">
          <svg viewBox="0 0 200 200" aria-hidden="true">
            <circle cx="100" cy="100" r={R} className="track" />
            <circle cx="100" cy="100" r={R} className="fill" strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - progress)} />
            <circle cx="100" cy="100" r="74" className="dash" />
            <circle cx="100" cy="100" r="99" className="dash rev" />
          </svg>
          <div>
            <b key={run.done}>{run.done}<span>/{run.cycles}</span></b>
            <small>{Math.round(progress * 100)}% sealed</small>
          </div>
        </div>

        <ul className="th-feed">
          {run.feed.map((f) => <li key={f.id}>{f.text}</li>)}
        </ul>
      </div>

      <footer className="th-bottom">
        <div className="th-boxes">
          <div className="hud"><label>{over ? "Cycles sealed" : "Amount"}</label><b>{over ? `${run.done} / ${run.cycles}` : `${run.amount} ${run.sym}`}</b></div>
          <div className="hud"><label>{over ? "Run time" : run.phase === "sell" ? "Min receive" : "Max spend"}</label><b>{over ? elapsed : `${run.limit} ${run.quote}`}</b></div>
          <div className="hud">
            <label>Last tx</label>
            {run.tx && !run.sim
              ? <a href={`https://basescan.org/tx/${run.tx}`} target="_blank" rel="noreferrer">{short(run.tx)} ↗</a>
              : <b>{run.sim ? "simulated" : "—"}</b>}
          </div>
        </div>

        {!over && (
          <ol className="th-steps">
            {STEPS.map(([id, label], i) => (
              <li key={id} className={i < at ? "done" : i === at ? "now" : ""}>{label}</li>
            ))}
          </ol>
        )}

        <div className="th-chain" aria-hidden="true">
          {Array.from({ length: Math.min(run.cycles, 40) }, (_, i) => {
            const lit = Math.floor(progress * Math.min(run.cycles, 40));
            return <i key={i} className={i < lit ? "lit" : i === lit && !over ? "next" : ""} />;
          })}
        </div>
      </footer>
    </div>
  );
}
