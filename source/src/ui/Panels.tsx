import { memo } from "react";

// Static markup: the cycle engine updates these nodes by id, so this never re-renders.
function Panels() {
  return (
    <div className="shell">



<nav className="nav">
  <div className="nav-inner">
    <div className="brand"><span className="brand-dot"></span>Cycle<b>Trader</b></div>
    <div className="nav-links">
      <a href="#" data-page="dash" className="nav-link active">Dashboard</a>
      <a href="#" data-page="engine" className="nav-link">Engine</a>
      <a href="#" data-page="analytics" className="nav-link">Analytics</a>
      <a href="#" data-page="docs" className="nav-link">Docs</a>
    </div>
    <div className="wallet-chip" id="walletChip"><span className="dot"></span>Wallet not loaded</div>
  </div>
</nav>

<main className="pages">

  {/* ============ DASHBOARD ============ */}
  <section className="page active" id="page-dash">
    <header className="hero">
      <div className="hero-left">
        <div className="pill"><span className="pulse-dot"></span>LIVE ON BASE MAINNET · PANCAKESWAP V3</div>
        <h1>Volume, engineered.<br /><span className="grad">Cycles, automated.</span></h1>
        <p className="sub">Institutional-grade cycle engine for concentrated-liquidity pools. Minimum gas execution, browser-only keys, real-time 3D feedback on every trade.</p>
        <div className="hero-ctas">
          <button className="btn btn-primary big" data-page="engine">Launch Engine <span className="arr">→</span></button>
          <button className="btn btn-ghost big" data-page="docs">How it works</button>
        </div>
        <div className="kpi-row">
          <div className="kpi"><b id="kPrice">—</b><label>Pool price</label></div>
          <div className="kpi"><b id="kLiq">—</b><label>Liquidity</label></div>
          <div className="kpi"><b>0.01%</b><label>Fee tier</label></div>
          <div className="kpi"><b id="kGas">—</b><label>Gas balance</label></div>
        </div>
      </div>
      <div className="hero-right">
        <div className="scene-overlay">
          <div className="s-tag" id="stSym">TOKEN</div>
          <div className="s-tag dim" id="stPrice">$—</div>
        </div>
      </div>
    </header>
  </section>

  {/* ============ ENGINE ============ */}
  <section className="page" id="page-engine">
    <div className="page-head">
      <h1>Cycle <span className="grad">Engine</span></h1>
      <p>Configure the pool, load, and run buy/sell cycles. Everything executes client-side.</p>
    </div>
    <div className="grid2">
      <section className="card glass">
        <h2><span className="ic">⚙</span> Configuration</h2>
        <label>RPC endpoint</label>
        <input id="inRpc" defaultValue="https://mainnet.base.org" spellCheck={false} />
        <div className="row2">
          <div><label>Quote token (pay with)</label><input id="inQuote" defaultValue="0x5038c67d7a7652a0451b03038260fa6d3dffc2eb" spellCheck={false} /></div>
          <div><label>Trade token (buy/sell)</label><input id="inToken" defaultValue="0xbb8d01509c98f4719c0934c18009fa5bc26dbbb4" spellCheck={false} /></div>
        </div>
        <label>Pool address</label>
        <input id="inPool" defaultValue="0x19e189ac128821cd335dff0488b70252cf22202a" spellCheck={false} />
        <label>Private key <em>· stays in this browser tab</em></label>
        <input id="inPk" type="password" placeholder="0x…" spellCheck={false} autoComplete="off" />
        <div className="row2">
          <div><label>Amount per cycle (tokens)</label><input id="inAmount" defaultValue="5000" inputMode="decimal" /></div>
          <div><label>Cycles</label><input id="inCycles" defaultValue="4" inputMode="numeric" /></div>
        </div>
        <div className="row2">
          <div><label>Slippage %</label><input id="inSlip" defaultValue="2" inputMode="decimal" /></div>
          <div><label>Gas strategy</label><input defaultValue="Base minimum · 0.001 gwei prio" disabled={true} /></div>
        </div>
        <button className="btn btn-ghost" id="btnLoad">◈ Load pool &amp; verify router</button>
        <div className="chips">
          <span className="chip" id="chipRouter">Router: —</span>
          <span className="chip" id="chipPair">Pair: —</span>
          <span className="chip" id="chipBal">Balances: —</span>
        </div>
      </section>

      <section className="card glass">
        <h2><span className="ic">⚡</span> Execution</h2>
        <div className="stats">
          <div><label>Est. buy cost</label><b id="stBuy">—</b></div>
          <div><label>Est. sell return</label><b id="stSell">—</b></div>
          <div><label>Net / cycle</label><b id="stNet">—</b></div>
          <div><label>Progress</label><b id="stDone">0 / 0</b></div>
          <div><label>ETH gas left</label><b id="stGas">—</b></div>
          <div><label>Status</label><b id="stStatus">idle</b></div>
        </div>
        <div className="progress"><div className="bar" id="bar"></div></div>
        <div className="btnrow">
          <button className="btn btn-start" id="btnStart">▶ Start cycles</button>
          <button className="btn btn-stop" id="btnStop">■ Stop</button>
        </div>
        <div className="console" id="log"><div className="logline dim">— console ready —</div></div>
      </section>
    </div>
  </section>

  {/* ============ ANALYTICS ============ */}
  <section className="page" id="page-analytics">
    <div className="page-head">
      <h1>Cycle <span className="grad">Analytics</span></h1>
      <p>Local history of every cycle executed in this browser.</p>
    </div>
    <div className="kpi-row wide">
      <div className="kpi"><b id="aCycles">0</b><label>Total cycles</label></div>
      <div className="kpi"><b id="aVol">0</b><label>Tokens cycled</label></div>
      <div className="kpi"><b id="aCost">0</b><label>Net cost</label></div>
      <div className="kpi"><b id="aTxs">0</b><label>Transactions</label></div>
    </div>
    <div className="card glass">
      <h2><span className="ic">▤</span> History</h2>
      <div className="tablewrap">
        <table className="table" id="histTable">
          <thead><tr><th>#</th><th>Time</th><th>Amount</th><th>Est. cost</th><th>Est. return</th><th>Txs</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>
      <button className="btn btn-stop" id="btnClear" style={{ maxWidth: 220 }}>Clear history</button>
    </div>
  </section>

  {/* ============ DOCS ============ */}
  <section className="page" id="page-docs">
    <div className="page-head">
      <h1>How it <span className="grad">works</span></h1>
      <p>Three steps. Zero servers. Keys never leave the page.</p>
    </div>
    <div className="steps">
      <div className="card glass step"><div className="stepnum">1</div><h3>Load the pool</h3><p>Paste the pool address and token pair. The app reads slot0 price, in-range liquidity, and verifies the PancakeSwap V3 router against the pool's factory automatically.</p></div>
      <div className="card glass step"><div className="stepnum">2</div><h3>Set your cycle</h3><p>Choose amount (default 5000 tokens), number of cycles, and slippage. Approvals are sent automatically — infinite allowance, one-time per token.</p></div>
      <div className="card glass step"><div className="stepnum">3</div><h3>Run</h3><p>Each cycle buys exactly your amount (exactOutputSingle), then sells it back (exactInputSingle) with minimum-fee EIP-1559 gas on Base. Watch it live in the console and the 3D cutscenes.</p></div>
    </div>
    <div className="card glass warn-card">
      <h2><span className="ic">⚠</span> Safety</h2>
      <p>· Use a burner key only — anything with real value should never be pasted into a web page.<br />
         · The quote token here ("USDT.Z") is not canonical USDT. Verify what you're trading.<br />
         · Every tx is signed locally and broadcast straight to the RPC — nothing is logged or transmitted anywhere else.</p>
    </div>
  </section>

</main>

<footer>CycleTrader · client-side execution · PancakeSwap V3 · Base mainnet · <span className="dim">burner keys only</span></footer>

<div className="toasts" id="toasts"></div>
    </div>
  );
}

export default memo(Panels);
