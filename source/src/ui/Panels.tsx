import { memo } from "react";
import EnginePage from "./EnginePage";
import CreatePage from "./CreatePage";
import LaunchesPage from "./LaunchesPage";
import Logo from "./Logo";
import desk from "../assets/desk.webp";

// Static markup: the cycle engine updates these nodes by id, so this never re-renders.
function Panels() {
  return (
    <>
    <div className="shell">



<nav className="nav">
  <div className="nav-inner">
    <div className="brand"><Logo className="brand-logo" /><span>Crypto Junkie</span></div>
    <div className="nav-links">
      <a href="#" data-page="dash" className="nav-link active">Dashboard</a>
      <a href="#" data-page="engine" className="nav-link">Console</a>
      <a href="#" data-page="create" className="nav-link portal-link">◎ Zora Portal</a>
      <a href="#" data-page="launches" className="nav-link">Launches</a>
      <a href="#" data-page="analytics" className="nav-link">Analytics</a>
      <a href="#" data-page="docs" className="nav-link">Docs</a>
    </div>
    <button type="button" className="wallet-chip" id="walletChip" data-setup="" title="Wallet & pool"><span className="dot"></span>Wallet not loaded</button>
  </div>
</nav>

<main className="pages">

  {/* ============ DASHBOARD ============ */}
  <section className="page active" id="page-dash">
    <header className="hero">
      <div className="hero-left">
        <div className="pill"><span className="pulse-dot"></span>LIVE ON BASE MAINNET · PANCAKESWAP V3</div>
        <h1 className="drip-title">Crypto<br />Junkie</h1>
          <p className="tagline">Liquidity cycles for people who never log off.</p>
        <p className="sub">Cycle engine for concentrated-liquidity pools. Low-gas execution, browser-only keys and live 3D feedback on every trade.</p>
        <div className="hero-ctas">
          <button className="btn btn-primary big" data-page="create">◎ Create coin <span className="arr">→</span></button>
          <button className="btn btn-ghost big" data-page="engine">Open Console <span className="arr">→</span></button>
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
    <figure className="poster">
      <img src={desk} alt="A tired trader at a desk full of charts and energy drink cans" />
      <figcaption>Chronically online. Keys stay local.</figcaption>
    </figure>
  </section>

  <EnginePage />
  <CreatePage />
  <LaunchesPage />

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
      <div className="history-actions">
        <button className="btn btn-ghost" id="btnCsv">⤓ Export CSV</button>
        <button className="btn btn-stop" id="btnClear">Clear history</button>
      </div>
    </div>
  </section>

  {/* ============ DOCS ============ */}
  <section className="page" id="page-docs">
    <div className="page-head">
      <h1>How it <span className="grad">works</span></h1>
      <p>Keys never leave the page.</p>
    </div>
    <div className="steps">
      <div className="card glass step"><div className="stepnum">1</div><h3>Load the pool</h3><p>Open Wallet &amp; Pool and paste the pool address and token pair. The app reads slot0 price, in-range liquidity, and verifies the PancakeSwap V3 router against the pool's factory automatically.</p></div>
      <div className="card glass step"><div className="stepnum">2</div><h3>Set your cycle</h3><p>Choose amount (default 5000 tokens), number of cycles, and slippage. Approvals are sent automatically — infinite allowance, one-time per token.</p></div>
      <div className="card glass step"><div className="stepnum">3</div><h3>Run</h3><p>Each cycle buys exactly your amount (exactOutputSingle), then sells it back (exactInputSingle) with minimum-fee EIP-1559 gas on Base. Everything shows in the console: the mascot, the slime tank and the log.</p></div>
    </div>
    <div className="card glass">
      <h2><span className="ic">◎</span> Zora Portal</h2>
      <p>· Upload a logo, paste a Pinata JWT, pick a name and ticker, then launch. The JWT is kept in memory only.<br />
         · Every coin is paired with darkwebhacker (0xbb8d…bbb4), and the dev buy is paid in it.<br />
         · Default start price is 0.00000002 darkwebhacker per coin. Switch to "total mcap" to type a market cap instead.<br />
         · The launch is simulated first. The approval is for the exact dev-buy amount.</p>
    </div>
    <div className="card glass warn-card">
      <h2><span className="ic">⚠</span> Safety</h2>
      <p>· Use a burner key only — anything with real value should never be pasted into a web page.<br />
         · The quote token here ("USDT.Z") is not canonical USDT. Verify what you're trading.<br />
         · Every tx is signed locally and broadcast straight to the RPC — nothing is logged or transmitted anywhere else.</p>
    </div>
  </section>

</main>

<footer>Crypto Junkie · client-side execution · PancakeSwap V3 · Zora coins · Base mainnet · <span className="dim">burner keys only</span></footer>

    </div>
<div className="toasts" id="toasts"></div>
    </>
  );
}

export default memo(Panels);
