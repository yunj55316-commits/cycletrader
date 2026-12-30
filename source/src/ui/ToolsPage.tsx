import { memo, useState } from "react";
import { ethers } from "ethers";
import { BUY_HOOK, CYCLE_ROUTER, PAIR_TOKEN, TOKEN_ABI } from "../zora/config";
import { num, usd, useMarket } from "../zora/market";
import { errorText, fees, getSigner, readProvider, type WalletMode } from "../zora/wallet";

const SPENDERS = [["Cycle router (PancakeSwap V3)", CYCLE_ROUTER], ["Zora dev-buy hook", BUY_HOOK]] as const;
const QUOTE_DEFAULT = "0x5038c67d7a7652a0451b03038260fa6d3dffc2eb";

type Row = { token: string; symbol: string; spender: string; name: string; amount: string };
type Info = { name: string; symbol: string; supply: string; currency: string; version: string; price: string };

function Approvals() {
  const [mode, setMode] = useState<WalletMode>("burner");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [extra, setExtra] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const scan = async () => {
    setBusy(true);
    setNote("Scanning…");
    try {
      const { signer, address } = await getSigner(mode);
      const field = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? "";
      const tokens = [...new Set([PAIR_TOKEN, QUOTE_DEFAULT, field("inQuote"), field("inToken"), extra.trim()].filter((t) => ethers.utils.isAddress(t)).map((t) => ethers.utils.getAddress(t.toLowerCase())))];
      const found: Row[] = [];
      for (const t of tokens) {
        const c = new ethers.Contract(t, TOKEN_ABI, signer);
        const symbol: string = await c.symbol().catch(() => t.slice(0, 8));
        for (const [name, spender] of SPENDERS) {
          const a: ethers.BigNumber = await c.allowance(address, spender);
          if (a.gt(0)) found.push({ token: t, symbol, spender, name, amount: a.gt(ethers.constants.MaxUint256.div(2)) ? "Unlimited" : num(Number(ethers.utils.formatEther(a))) });
        }
      }
      setRows(found);
      setNote(`Checked ${tokens.length} token(s) for ${address.slice(0, 8)}…`);
    } catch (e) {
      setNote(errorText(e));
    }
    setBusy(false);
  };

  const revoke = async (r: Row) => {
    setBusy(true);
    setNote(`Revoking ${r.symbol}…`);
    try {
      const { signer } = await getSigner(mode);
      const tx = await new ethers.Contract(r.token, TOKEN_ABI, signer).approve(r.spender, 0, await fees(mode, signer.provider!));
      await tx.wait(1);
      setRows((all) => all?.filter((x) => x !== r) ?? null);
      setNote(`${r.symbol} allowance revoked.`);
    } catch (e) {
      setNote(errorText(e));
    }
    setBusy(false);
  };

  return (
    <div className="card glass">
      <h2><span className="ic">🛡</span> Approval guard</h2>
      <p className="fine">The cycle engine approves an unlimited amount. Revoke it when you are done.</p>
      <div className="pick">
        <button className={mode === "burner" ? "on" : ""} onClick={() => { setMode("burner"); setRows(null); }}>Burner key</button>
        <button className={mode === "browser" ? "on" : ""} onClick={() => { setMode("browser"); setRows(null); }}>Browser wallet</button>
      </div>
      <label htmlFor="tExtra">Also check this token</label>
      <input id="tExtra" value={extra} placeholder="0x… (optional)" spellCheck={false} onChange={(e) => setExtra(e.target.value)} />
      <button className="btn btn-primary" disabled={busy} onClick={() => void scan()}>Scan approvals</button>
      {rows?.map((r) => (
        <div className="allow" key={r.token + r.spender}>
          <div><b>{r.symbol} · {r.amount}</b><small>{r.name}</small></div>
          <button disabled={busy} onClick={() => void revoke(r)}>Revoke</button>
        </div>
      ))}
      {rows && !rows.length && <p className="okline">✓ No open approvals found for these tokens.</p>}
      <p className="fine" role="status">{note}</p>
    </div>
  );
}

function Inspector() {
  const [addr, setAddr] = useState(PAIR_TOKEN);
  const [info, setInfo] = useState<Info | null>(null);
  const [note, setNote] = useState("");

  const inspect = async () => {
    setInfo(null);
    if (!ethers.utils.isAddress(addr.trim().toLowerCase())) return setNote("That is not an address.");
    setNote("Reading chain…");
    try {
      const c = new ethers.Contract(addr.trim().toLowerCase(), [...TOKEN_ABI, "function currency() view returns (address)", "function contractVersion() view returns (string)"], readProvider());
      const [name, symbol, supply, dec] = await Promise.all([c.name(), c.symbol(), c.totalSupply(), c.decimals()]);
      const currency: string = await c.currency().catch(() => "");
      const version: string = await c.contractVersion().catch(() => "");
      const dex = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${c.address}`).then((r) => r.json()).catch(() => null);
      const best = (dex?.pairs ?? [])
        .filter((p: { baseToken: { address: string } }) => p.baseToken.address.toLowerCase() === c.address.toLowerCase())
        .sort((a: { liquidity?: { usd: number } }, b: { liquidity?: { usd: number } }) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0];
      setInfo({ name, symbol, supply: num(Number(ethers.utils.formatUnits(supply, dec))), currency, version, price: best?.priceUsd ? usd(Number(best.priceUsd)) : "no market" });
      setNote("");
    } catch (e) {
      setNote("Could not read a token there: " + errorText(e));
    }
  };

  return (
    <div className="card glass">
      <h2><span className="ic">🔍</span> Coin inspector</h2>
      <label htmlFor="tInspect">Token address</label>
      <input id="tInspect" value={addr} spellCheck={false} onChange={(e) => setAddr(e.target.value)} />
      <button className="btn btn-primary" onClick={() => void inspect()}>Inspect</button>
      {info && (
        <div className="post-stats wrap">
          <div><label>Name</label><b>{info.name}</b></div>
          <div><label>Ticker</label><b>{info.symbol}</b></div>
          <div><label>Supply</label><b>{info.supply}</b></div>
          <div><label>Price</label><b>{info.price}</b></div>
          <div><label>Zora coin</label><b>{info.currency ? `v${info.version || "?"}` : "no"}</b></div>
          <div><label>Backed by</label><b>{info.currency ? `${info.currency.slice(0, 6)}…${info.currency.slice(-4)}` : "—"}</b></div>
        </div>
      )}
      <p className="fine" role="status">{note}</p>
    </div>
  );
}

function Converter() {
  const m = useMarket();
  const [amount, setAmount] = useState("1000");
  const [from, setFrom] = useState<"pair" | "zora" | "eth">("pair");
  const value = (Number(amount) || 0) * (m[from]?.price ?? NaN);
  const label = { pair: m.pair?.symbol ?? "Paired token", zora: "ZORA", eth: "ETH" };
  return (
    <div className="card glass">
      <h2><span className="ic">⇄</span> Converter</h2>
      <label htmlFor="tAmt">Amount</label>
      <input id="tAmt" value={amount} inputMode="decimal" onChange={(e) => setAmount(e.target.value)} />
      <div className="pick">
        {(["pair", "zora", "eth"] as const).map((k) => <button key={k} className={from === k ? "on" : ""} onClick={() => setFrom(k)}>{label[k]}</button>)}
      </div>
      <div className="post-stats wrap">
        <div><label>US dollars</label><b>{usd(value)}</b></div>
        {(["pair", "zora", "eth"] as const).filter((k) => k !== from).map((k) => <div key={k}><label>{label[k]}</label><b>{m[k] ? num(value / m[k]!.price) : "—"}</b></div>)}
      </div>
      <p className="fine">Spot prices from DexScreener. They ignore price impact.</p>
    </div>
  );
}

function ToolsPage() {
  return (
    <section className="page" id="page-tools">
      <div className="page-head">
        <h1>Operator <span className="grad">Toolbox</span></h1>
        <p>Safety and lookup tools. Reading needs no wallet; revoking sends one transaction.</p>
      </div>
      <div className="tools-grid">
        <Approvals />
        <Inspector />
        <Converter />
      </div>
    </section>
  );
}

export default memo(ToolsPage);
