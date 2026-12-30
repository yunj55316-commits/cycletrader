import { memo } from "react";
import JunkieHud from "./JunkieHud";
import { COMMANDS, runCommand } from "./commands";

const PHASES = [
  ["approve", "🔑", "Approve"],
  ["buy", "↘", "Buy"],
  ["confirm", "⛓", "Confirm"],
  ["sell", "↗", "Sell"],
  ["sealed", "✓", "Sealed"],
];

// The engine and terminal helpers update these nodes by id, so this component never re-renders.
function EnginePage() {
  return (
    <section className="page" id="page-engine">
      <div className="page-head row">
        <div>
          <h1>Junkie <span className="grad">Console</span></h1>
          <p>Connect, review the cost, run. Simulate shows the whole flow without a wallet.</p>
        </div>
        <button className="btn btn-primary" data-setup="">⚙ Wallet &amp; Pool</button>
      </div>

      <div className="stats stats-deck">
        <div className="tilt"><label>Buy cost</label><b id="stBuy">—</b></div>
        <div className="tilt"><label>Sell return</label><b id="stSell">—</b></div>
        <div className="tilt"><label>Net / cycle</label><b id="stNet">—</b></div>
        <div className="tilt"><label>Progress</label><b id="stDone">0 / 0</b></div>
        <div className="tilt"><label>ETH gas</label><b id="stGas">—</b></div>
        <div className="tilt"><label>Status</label><b id="stStatus">idle</b></div>
      </div>

      <div className="terminal-grid">
        <section className="card glass config-card">
          <h2><span className="ic">⟳</span> Cycle setup</h2>
          <label htmlFor="inAmount">Amount per cycle</label>
          <input id="inAmount" defaultValue="5000" inputMode="decimal" />
          <div className="row2">
            <div><label htmlFor="inCycles">Cycles</label><input id="inCycles" defaultValue="4" inputMode="numeric" /></div>
            <div><label htmlFor="inSlip">Slippage %</label><input id="inSlip" defaultValue="2" inputMode="decimal" /></div>
          </div>
          <div className="chips">
            <span className="chip total" id="stTotal">Est. total cost: —</span>
            <span className="chip" id="chipRouter">Router: —</span>
            <span className="chip" id="chipPair">Pair: —</span>
            <span className="chip" id="chipBal">Balances: —</span>
          </div>
          <button className="btn btn-ghost" data-setup="">Edit wallet, tokens &amp; pool</button>
          <p className="fine">Gas priority 0.001 gwei · your key stays in this tab.</p>
        </section>

        <section className="card glass term-card">
          <div className="term-head">
            <span className="lights"><i /><i /><i /></span>
            <span className="term-title">junkie@base</span>
            <button type="button" className="expand" onClick={(e) => { const c = e.currentTarget.closest(".term-card")!; e.currentTarget.textContent = c.classList.toggle("full") ? "⤡ Shrink" : "⤢ Full console"; }}>⤢ Full console</button>
            <span className="term-clock" id="elapsed">00:00</span>
          </div>

          <JunkieHud />

          <ol className="pipeline" id="pipeline">
            {PHASES.map(([id, icon, label]) => (
              <li key={id} data-step={id}><span className="node">{icon}</span>{label}</li>
            ))}
          </ol>
          <div className="phase-line" id="phLabel" role="status">Waiting to start</div>
          <div className="progress"><div className="bar" id="bar" /></div>

          <div className="btnrow run-row">
            <button className="btn btn-start" id="btnStart">▶ Start cycles</button>
            <button className="btn btn-sim" id="btnSim">◇ Simulate</button>
            <button className="btn btn-stop" id="btnStop">■ Stop</button>
          </div>

          <div className="term-tools">
            <div className="filters" role="group" aria-label="Filter log">
              <button data-filter="all" className="on">All</button>
              <button data-filter="tx">Transactions</button>
              <button data-filter="err">Errors</button>
            </div>
            <div className="filters">
              <button id="btnCopyLog">Copy</button>
              <button id="btnExportLog">Export</button>
              <button id="btnClearLog">Clear</button>
            </div>
          </div>
          <div className="console" id="log" data-filter="all"><div className="logline dim">— console ready · type help —</div></div>
          <form className="prompt" onSubmit={(e) => { e.preventDefault(); const i = e.currentTarget.elements.namedItem("cmd") as HTMLInputElement; runCommand(i.value); i.value = ""; }}>
            <span>$</span>
            <input name="cmd" list="cmds" placeholder="help · sim · status · start" aria-label="Console command" autoComplete="off" spellCheck={false} />
            <datalist id="cmds">{COMMANDS.map((c) => <option key={c} value={c} />)}</datalist>
            <button type="submit">Run</button>
          </form>
        </section>
      </div>
    </section>
  );
}

export default memo(EnginePage);
