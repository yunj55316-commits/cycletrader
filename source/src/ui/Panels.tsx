import { memo } from "react";
import EnginePage from "./EnginePage";
import CreatePage from "./CreatePage";
import LaunchesPage from "./LaunchesPage";
import Logo from "./Logo";
import Home from "./Home";
import TelegramIcon from "./TelegramIcon";
import { BOT_HANDLE, BOT_URL } from "./telegram";

// Static markup: the cycle engine updates these nodes by id, so this never re-renders.
function Panels() {
  return (
    <>
    <div className="shell">



<nav className="nav">
  <div className="nav-inner">
    <div className="brand"><Logo className="brand-logo" /><span>Crypto Junkie</span></div>
    <div className="nav-links">
      <a href="#" data-page="dash" className="nav-link active">Home</a>
      <a href="#" data-page="create" className="nav-link portal-link">🚀 Launchpad</a>
      <a href="#" data-page="launches" className="nav-link">My coins</a>
      <div className="nav-menu">
        <button type="button" className="nav-link" aria-haspopup="true" aria-expanded="false">⟳ Cycle ▾</button>
        <div>
          <a href="#" data-page="engine" className="nav-link">▶ Console</a>
          <a href="#" data-page="analytics" className="nav-link">▤ Analytics</a>
        </div>
      </div>
      <a href="#" data-page="docs" className="nav-link">Docs</a>
    </div>
    <a className="tg-nav" href={BOT_URL} target="_blank" rel="noopener noreferrer" aria-label="Telegram bot"><TelegramIcon /><span>Telegram bot</span></a>
    <button type="button" className="wallet-chip" id="walletChip" data-setup="" title="Wallet & pool"><span className="dot"></span>Console key</button>
  </div>
</nav>

<main className="pages">

  <Home />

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
      <h2><span className="ic">🚀</span> Launchpad</h2>
      <p>· <b>Base:</b> Junkie Multicurve (Uniswap v4), always paired with darkwebhacker (0xbb8d…bbb4). The first buy lands in the launch transaction.<br />
         · <b>Solana:</b> Junkie SOL Curve, powered by Meteora Dynamic Bonding Curve. Migrates to DAMM v2 at about 8.2× the start price.<br />
         · <b>BNB Chain:</b> Junkie BNB Foundation, powered by Genius.fun. Terms are fixed by Genius.<br />
         · <b>Ethereum:</b> Junkie ETH Market, powered by sender.family, into a locked Uniswap v4 market. Its contracts are unaudited.<br />
         · Every launch is simulated before it is sent. Keys and the Pinata JWT are never saved.</p>
    </div>
    <div className="card glass warn-card">
      <h2><span className="ic">⚠</span> Safety</h2>
      <p>· Use a burner key only — anything with real value should never be pasted into a web page.<br />
         · The quote token here ("USDT.Z") is not canonical USDT. Verify what you're trading.<br />
         · Every tx is signed locally and broadcast straight to the RPC — nothing is logged or transmitted anywhere else.</p>
    </div>
  </section>

</main>

<footer><Logo className="foot-logo" />Crypto Junkie · client-side execution · Base · Solana · BNB Chain · Ethereum · <span className="dim">burner keys only</span> · <a href={BOT_URL} target="_blank" rel="noopener noreferrer">{BOT_HANDLE}</a></footer>

    </div>
<div className="toasts" id="toasts"></div>
    </>
  );
}

export default memo(Panels);
