import { memo } from "react";

const PHASES = [
  ["approve", "🔑", "Approve"],
  ["buy", "↘", "Buy"],
  ["confirm", "⛓", "Confirm"],
  ["sell", "↗", "Sell"],
  ["sealed", "✓", "Sealed"],
];

// Static markup: the engine and terminal helpers update these nodes by id.
function EnginePage() {
  return (
    <section className="page" id="page-engine">
      <div className="page-head">
        <h1>Cycle <span className="grad">Terminal</span></h1>
        <p>Load the pool, review the cost, then run. Try Simulate first to see the whole flow without a wallet.</p>
      </div>

      <div className="stats stats-deck">
        <div className="tilt"><label>Est. buy cost</label><b id="stBuy">—</b></div>
        <div className="tilt"><label>Est. sell return</label><b id="stSell">—</b></div>
        <div className="tilt"><label>Net / cycle</label><b id="stNet">—</b></div>
        <div className="tilt"><label>Progress</label><b id="stDone">0 / 0</b></div>
        <div className="tilt"><label>ETH gas left</label><b id="stGas">—</b></div>
        <div className="tilt"><label>Status</label><b id="stStatus">idle</b></div>
      </div>

      <div className="terminal-grid">
        <section className="card glass config-card">
          <h2><span className="ic">⚙</span> Configuration</h2>
          <fieldset>
            <legend>Connection</legend>
            <label htmlFor="inRpc">RPC endpoint</label>
            <input id="inRpc" defaultValue="https://mainnet.base.org" spellCheck={false} />
            <label htmlFor="inPk">Private key <em>· stays in this browser tab</em></label>
            <input id="inPk" type="password" placeholder="0x…" spellCheck={false} autoComplete="off" />
          </fieldset>
          <fieldset>
            <legend>Market</legend>
            <label htmlFor="inQuote">Quote token (pay with)</label>
            <input id="inQuote" defaultValue="0x5038c67d7a7652a0451b03038260fa6d3dffc2eb" spellCheck={false} />
            <label htmlFor="inToken">Trade token (buy/sell)</label>
            <input id="inToken" defaultValue="0xbb8d01509c98f4719c0934c18009fa5bc26dbbb4" spellCheck={false} />
            <label htmlFor="inPool">Pool address</label>
            <input id="inPool" defaultValue="0x19e189ac128821cd335dff0488b70252cf22202a" spellCheck={false} />
          </fieldset>
          <fieldset>
            <legend>Cycle</legend>
            <div className="row2">
              <div><label htmlFor="inAmount">Amount per cycle</label><input id="inAmount" defaultValue="5000" inputMode="decimal" /></div>
              <div><label htmlFor="inCycles">Cycles</label><input id="inCycles" defaultValue="4" inputMode="numeric" /></div>
            </div>
            <div className="row2">
              <div><label htmlFor="inSlip">Slippage %</label><input id="inSlip" defaultValue="2" inputMode="decimal" /></div>
              <div><label>Gas strategy</label><input defaultValue="0.001 gwei prio" disabled /></div>
            </div>
          </fieldset>
          <button className="btn btn-ghost" id="btnLoad">◈ Load pool &amp; verify router</button>
          <div className="chips">
            <span className="chip" id="chipRouter">Router: —</span>
            <span className="chip" id="chipPair">Pair: —</span>
            <span className="chip" id="chipBal">Balances: —</span>
          </div>
        </section>

        <section className="card glass term-card">
          <div className="term-head">
            <span className="lights"><i /><i /><i /></span>
            <span className="term-title">cycle-terminal</span>
            <span className="term-clock" id="elapsed">00:00</span>
          </div>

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
          <div className="console" id="log" data-filter="all"><div className="logline dim">— console ready —</div></div>
        </section>
      </div>
    </section>
  );
}

export default memo(EnginePage);
