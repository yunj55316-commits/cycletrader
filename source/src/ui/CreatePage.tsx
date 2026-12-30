import { solanaWallet } from "../wallet/kit";
import { ConnectedWallet } from "../wallet/ConnectKit";
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import { ethers } from "ethers";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import { launchBase } from "../launch/base/launch";
import { DEFAULT_START_PRICE, PAIR_FALLBACK_SYMBOL, PAIR_TOKEN, TOKEN_ABI } from "../launch/base/config";
import { priceToTick, tickToPrice, TOTAL_SUPPLY, walk } from "../launch/base/curve";
import { launchBnb } from "../launch/bnb";
import { launchEth, mcapForTick, openingOut, tickForMcap, DEFAULT_TICK } from "../launch/eth";
import { launchSol, MIGRATION_MULTIPLE, solQuote } from "../launch/sol";
import { evmSigner } from "../launch/evm";
import { NETWORKS } from "../launch/networks";
import { pinMetadata, testJwt } from "../launch/pinata";
import { num, usd, useMarket } from "../launch/market";
import { gateway, saveLaunch } from "../launch/history";
import { errorText } from "../launch/wallet";
import type { Ctx, LaunchResult, NetworkId, WalletMode } from "../launch/types";
import CurveChart from "./CurveChart";
import ChainLogo from "./ChainLogo";
import { forge } from "./forgeEvents";

const CATEGORIES = ["meme", "art", "music", "gaming", "tech", "ai", "community"];
const WIZARD = ["Coin", "Market", "Wallet", "Launch"];
const DRAFT = "cj_coin_draft";
const IDS = Object.keys(NETWORKS) as NetworkId[];

type Market = { start: string; devBuy: string; slippage: string; payout: string };
type Draft = {
  network: NetworkId; name: string; symbol: string; description: string; category: string; website: string; twitter: string; telegram: string;
  priceMode: "price" | "mcap"; referrer: string; holderRewards: boolean; markets: Record<NetworkId, Market>; rpcs: Record<NetworkId, string>;
};

const market = (start: string, devBuy: string): Market => ({ start, devBuy, slippage: "5", payout: "" });
const EMPTY: Draft = {
  network: "base", name: "", symbol: "", description: "", category: "meme", website: "", twitter: "", telegram: "",
  priceMode: "price", referrer: "", holderRewards: false,
  markets: {
    base: market(DEFAULT_START_PRICE, "1"),
    solana: market("30", "0.1"),
    bnb: market("", "0.01"),
    eth: market(mcapForTick(DEFAULT_TICK).toFixed(2), "0.01"),
  },
  rpcs: { base: "", solana: "", bnb: "", eth: "" },
};

function loadDraft(): Draft {
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT) || "{}") as Partial<Draft>;
    return { ...EMPTY, ...saved, markets: { ...EMPTY.markets, ...saved.markets }, rpcs: { ...EMPTY.rpcs, ...saved.rpcs } };
  } catch {
    return EMPTY;
  }
}

function thumbnail(img: HTMLImageElement) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 96;
  const s = Math.min(img.width, img.height);
  cv.getContext("2d")!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 96, 96);
  return cv.toDataURL("image/jpeg", 0.82);
}

const field = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? "";
const isDecimal = (v: string) => /^(\d+\.?\d{0,18}|\.\d{1,18})$/.test(v);

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="fld">
      <span>{label}{hint && <em> · {hint}</em>}</span>
      {children}
    </label>
  );
}

function CreatePage() {
  const quotes = useMarket();
  const [d, setD] = useState<Draft>(loadDraft);
  const [at, setAt] = useState(0);
  const [image, setImage] = useState<{ file: File; url: string; thumb: string } | null>(null);
  const [media, setMedia] = useState<File | null>(null);
  const [jwt, setJwt] = useState("");
  const [jwtState, setJwtState] = useState("");
  const [mode, setMode] = useState<WalletMode>("burner");
  const [keys, setKeys] = useState({ evm: "", sol: "" });
  const [balance, setBalance] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(LaunchResult & { network: NetworkId }) | null>(null);
  const [over, setOver] = useState(false);
  const pinned = useRef<{ key: string; cid: string; imageCid: string } | null>(null);

  const id = d.network;
  const net = NETWORKS[id];
  const m = d.markets[id];
  const pairSym = quotes.pair?.symbol ?? PAIR_FALLBACK_SYMBOL;
  const quote = id === "base" ? pairSym : net.coin;
  const isSol = id === "solana";
  const key = isSol ? keys.sol : keys.evm;

  const set = (p: Partial<Draft>) => setD((v) => ({ ...v, ...p }));
  const setM = (p: Partial<Market>) => setD((v) => ({ ...v, markets: { ...v.markets, [v.network]: { ...v.markets[v.network], ...p } } }));
  useEffect(() => localStorage.setItem(DRAFT, JSON.stringify(d)), [d]);
  useEffect(() => {
    setBalance("");
    setError("");
  }, [id, mode]);

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [busy]);

  // the home page chain cards pick a network
  useEffect(() => {
    const pick = (e: Event) => !busy && set({ network: (e as CustomEvent<NetworkId>).detail });
    addEventListener("cj-network", pick);
    return () => removeEventListener("cj-network", pick);
  }, [busy]);

  // ---- numbers per network ----
  const start = Number(m.start);
  const dev = Math.max(0, Number(m.devBuy) || 0);
  const basePrice = d.priceMode === "price" ? start : start / TOTAL_SUPPLY;
  const startOk = id === "bnb" || (id === "base" ? isFinite(basePrice) && basePrice >= 1e-15 && basePrice <= 1e6 : start >= (isSol ? 1 : 0.1) && start <= 1e6);
  const startTick = id === "base" && startOk ? priceToTick(basePrice) : 0;
  const curve = useMemo(() => (id === "base" && startOk ? walk(startTick) : null), [id, startOk, startTick]);

  const estimate = useMemo(() => {
    if (!startOk || !dev) return 0;
    try {
      if (id === "base") return walk(startTick, dev).coins;
      if (id === "solana") return solQuote(start, m.devBuy).coins;
      if (id === "eth") return openingOut(dev, tickForMcap(start));
      const net = dev * 0.98; // Genius: 2% fee, 6 BNB virtual reserve
      return (net * TOTAL_SUPPLY) / (6 + net);
    } catch {
      return NaN;
    }
  }, [id, startOk, startTick, start, dev, m.devBuy]);

  const mcapText =
    !startOk ? "—"
    : id === "base" ? `${num(tickToPrice(startTick) * TOTAL_SUPPLY)} ${pairSym}`
    : id === "bnb" ? "6 BNB (fixed)"
    : id === "eth" ? `${mcapForTick(tickForMcap(start)).toFixed(2)} ETH`
    : `${num(start)} SOL`;
  const usdPrice = id === "base" ? quotes.pair?.price : id === "eth" ? quotes.eth?.price : undefined;
  const mcapUsd = usdPrice && startOk ? usd((id === "base" ? tickToPrice(startTick) * TOTAL_SUPPLY : start) * usdPrice) : "";

  const pickImage = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("The logo must be an image file.");
    if (file.size > 10 * 1024 * 1024) return setError("The logo must be under 10 MB.");
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setError("");
      setImage((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return { file, url, thumb: thumbnail(img) };
      });
    };
    img.onerror = () => setError("That image could not be read.");
    img.src = url;
  };

  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    pickImage(e.dataTransfer.files[0]);
  };

  const context = (): Ctx => ({
    mode,
    key: key.trim() || (isSol ? "" : field("inPk")),
    rpc: d.rpcs[id].trim() || (id === "base" && field("inRpc")) || net.rpc,
    step: (step, tx) => forge({ type: "step", step, tx }),
    log: (text) => forge({ type: "log", text }),
  });

  const checkBalance = async () => {
    setBalance("checking…");
    try {
      const ctx = context();
      if (isSol) {
        let owner: PublicKey;
        if (mode === "burner") {
          if (!ctx.key) throw new Error("Paste a Solana key first.");
          owner = Keypair.fromSecretKey(ctx.key.startsWith("[") ? Uint8Array.from(JSON.parse(ctx.key)) : bs58.decode(ctx.key)).publicKey;
        } else {
          const wallet = await solanaWallet();
          owner = new PublicKey(wallet.publicKey!.toBase58());
        }
        const lamports = await new Connection(ctx.rpc, "confirmed").getBalance(owner);
        setBalance(`${owner.toBase58().slice(0, 6)}… · ${(lamports / 1e9).toFixed(4)} SOL`);
      } else {
        const chain = id === "base" ? 8453 : id === "bnb" ? 56 : 1;
        const { signer, address } = await evmSigner(chain, net.chain, ctx);
        const coin = Number(ethers.utils.formatEther(await signer.getBalance())).toFixed(5);
        let pair = "";
        if (id === "base") pair = ` · ${num(Number(ethers.utils.formatEther(await new ethers.Contract(PAIR_TOKEN, TOKEN_ABI, signer).balanceOf(address))))} ${pairSym}`;
        setBalance(`${address.slice(0, 8)}… · ${coin} ${net.coin}${pair}`);
      }
    } catch (e) {
      setBalance(errorText(e));
    }
  };

  /** First problem in wizard step `i`, or an empty string. */
  const problem = (i: number) => {
    if (i === 0) {
      if (!image) return "Upload a logo.";
      if (!d.name.trim()) return "Enter a coin name.";
      if (!d.symbol.trim()) return "Enter a ticker.";
    }
    if (i === 1) {
      if (!startOk) return "The opening market value is out of range.";
      if (m.devBuy && !isDecimal(m.devBuy)) return "The first buy must be a plain number.";
      const slip = Number(m.slippage);
      if (!(slip >= 0 && slip <= 50)) return "Slippage must be between 0 and 50%.";
      const payout = m.payout.trim();
      if (payout) {
        try {
          if (isSol) new PublicKey(payout);
          else if (!ethers.utils.isAddress(payout)) throw new Error();
        } catch {
          return `Fee wallet is not a valid ${net.chain} address.`;
        }
      }
      if (id === "base" && d.referrer.trim() && !ethers.utils.isAddress(d.referrer.trim())) return "Referrer address is not valid.";
    }
    if (i === 2) {
      if (mode === "burner" && !(key.trim() || (!isSol && field("inPk")))) return `Paste a ${isSol ? "Solana" : "burner"} key, or pick Browser wallet.`;
      if (!jwt.trim()) return "Paste your Pinata JWT so the logo can be pinned.";
    }
    return "";
  };

  const go = (to: number) => {
    for (let i = 0; i < to; i++) {
      const p = problem(i);
      if (p) {
        setAt(i);
        return setError(p);
      }
    }
    setError("");
    setAt(to);
  };

  const preview = () =>
    forge({ type: "start", network: id, name: d.name || "Demo coin", symbol: d.symbol || "DEMO", pair: quote, logo: image?.url, devBuy: m.devBuy, preview: true });

  const run = async () => {
    const p = problem(0) || problem(1) || problem(2) || (id === "base" && document.getElementById("stStatus")?.textContent === "running" ? "The console is using this wallet. Wait for it to finish." : "");
    if (p) return setError(p);
    setBusy(true);
    setError("");
    setResult(null);
    forge({ type: "start", network: id, name: d.name.trim(), symbol: d.symbol.trim(), pair: quote, logo: image!.url, devBuy: m.devBuy || "0" });
    let sent = "";
    const ctx = context();
    const step = ctx.step;
    ctx.step = (s, tx) => {
      if (tx && (s === "confirm" || s === "done")) sent = tx;
      step(s, tx);
    };
    try {
      const info = {
        name: d.name.trim(), symbol: d.symbol.trim(), description: d.description.trim(),
        website: d.website.trim(), twitter: d.twitter.trim(), telegram: d.telegram.trim(),
      };
      // a retry with the same content reuses the earlier pin
      const pinKey = JSON.stringify([info, d.category, image!.file.name, image!.file.size, image!.file.lastModified, media?.name, media?.size, media?.lastModified]);
      if (pinned.current?.key !== pinKey)
        pinned.current = { key: pinKey, ...(await pinMetadata(jwt.trim(), { ...info, category: d.category, image: image!.file, media }, ctx.log)) };
      else ctx.log("reusing the files already pinned");
      const { cid, imageCid } = pinned.current;
      const common = { ...info, devBuy: m.devBuy || "0", slippage: Number(m.slippage), payout: m.payout.trim() };

      const out: LaunchResult =
        id === "base" ? await launchBase({ ...common, startTick, referrer: d.referrer.trim() }, `ipfs://${cid}`, ctx)
        : id === "solana" ? await launchSol({ ...common, uri: gateway(`ipfs://${cid}`), startMcap: start }, ctx)
        : id === "bnb" ? await launchBnb({ ...common, logo: gateway(`ipfs://${imageCid}`) }, ctx)
        : await launchEth({ ...common, uri: `ipfs://${cid}`, openMcap: start, holderRewards: d.holderRewards }, ctx);

      setResult({ ...out, network: id });
      void saveLaunch({
        network: id, coin: out.coin, tx: out.tx, name: info.name, symbol: info.symbol, image: image!.thumb, creator: out.creator,
        startPrice: mcapText, devBuy: common.devBuy, bought: out.bought, at: Date.now(),
      });
      forge({ type: "done", coin: out.coin, tx: out.tx, bought: out.bought });
    } catch (e) {
      const message = sent ? `${errorText(e)} — the transaction was already sent. Check the explorer before trying again.` : errorText(e);
      setError(message);
      forge({ type: "error", message, tx: sent || undefined });
    }
    setBusy(false);
  };

  const summary: [string, string][] = [
    ["Network", `${net.chain} · ${net.venue}`],
    ["Powered by", net.engine],
    ["Paid in", quote],
    ["Opening value", mcapText + (mcapUsd ? ` (${mcapUsd})` : "")],
    ["First buy", dev ? `${m.devBuy} ${quote}` : "none"],
    ["You get about", dev && isFinite(estimate) ? `${num(estimate)} coins` : "—"],
  ];

  return (
    <section className="page" id="page-create" style={{ "--accent": net.color } as CSSProperties}>
      <div className="lp-head">
        <div>
          <h1>Junkie <span className="grad">Launchpad</span></h1>
          <p>One coin form, four networks. Your wallet signs; keys are never saved.</p>
        </div>
        <button type="button" className="btn btn-sim fit" disabled={busy} onClick={preview}>▶ Preview cutscene</button>
      </div>

      <div className="nets" role="radiogroup" aria-label="Network">
        {IDS.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={n === id} className={n === id ? "on" : ""} disabled={busy} style={{ "--accent": NETWORKS[n].color } as CSSProperties} onClick={() => set({ network: n })}>
            <ChainLogo id={n} />
            <b>{NETWORKS[n].chain}</b>
            <span>{NETWORKS[n].venue}</span>
            <small>powered by {NETWORKS[n].engine}</small>
          </button>
        ))}
      </div>

      <div className="lp">
        <fieldset className="card glass lp-main" disabled={busy}>
          <ol className="wiz">
            {WIZARD.map((label, i) => (
              <li key={label} className={i === at ? "now" : i < at && !problem(i) ? "done" : ""}>
                <button type="button" onClick={() => go(i)}><i>{i + 1}</i>{label}</button>
              </li>
            ))}
          </ol>

          {at === 0 && (
            <div className="step">
              <div className="coin-row">
                <label className={`drop ${over ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} title="PNG, JPG, GIF, WEBP or SVG, up to 10 MB">
                  {image ? <img src={image.url} alt="Logo preview" /> : <span>⬆<small>Logo</small></span>}
                  <input type="file" accept="image/*" onChange={(e) => pickImage(e.target.files?.[0])} />
                </label>
                <div className="grid2 grow">
                  <Field label="Name"><input value={d.name} maxLength={32} placeholder="Junkie Cat" onChange={(e) => set({ name: e.target.value })} /></Field>
                  <Field label="Ticker"><input value={d.symbol} maxLength={10} placeholder="JCAT" onChange={(e) => set({ symbol: e.target.value.toUpperCase().replace(/\s/g, "") })} /></Field>
                </div>
              </div>
              <Field label="Description"><textarea rows={2} maxLength={1000} value={d.description} placeholder="What is this coin about?" onChange={(e) => set({ description: e.target.value })} /></Field>
              <details>
                <summary>Links, category and media</summary>
                <div className="grid2">
                  <Field label="Website"><input value={d.website} placeholder="https://…" onChange={(e) => set({ website: e.target.value })} /></Field>
                  <Field label="X / Twitter"><input value={d.twitter} placeholder="https://x.com/…" onChange={(e) => set({ twitter: e.target.value })} /></Field>
                  <Field label="Telegram"><input value={d.telegram} placeholder="https://t.me/…" onChange={(e) => set({ telegram: e.target.value })} /></Field>
                  <Field label="Category">
                    <select value={d.category} onChange={(e) => set({ category: e.target.value })}>
                      {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </Field>
                </div>
                <Field label="Media" hint="optional video, audio or art, max 50 MB">
                  <input type="file" accept="video/*,audio/*,image/*,text/html,model/gltf-binary" onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    if (f && f.size > 50 * 1024 * 1024) { e.target.value = ""; return setError("Media must be under 50 MB."); }
                    setMedia(f);
                  }} />
                </Field>
              </details>
            </div>
          )}

          {at === 1 && (
            <div className="step">
              <ul className="rules">{net.rules.map((r) => <li key={r}>{r}</li>)}</ul>
              <div className="grid2">
                {id === "base" && (
                  <Field label={d.priceMode === "price" ? "Start price" : "Start market cap"} hint={pairSym}>
                    <div className="with-btn">
                      <input inputMode="decimal" value={m.start} onChange={(e) => setM({ start: e.target.value })} />
                      <button type="button" title="Switch between price and market cap" onClick={() => {
                        const next = d.priceMode === "price" ? start * TOTAL_SUPPLY : start / TOTAL_SUPPLY;
                        set({ priceMode: d.priceMode === "price" ? "mcap" : "price" });
                        if (isFinite(next) && next > 0) setM({ start: next.toLocaleString("en-US", { useGrouping: false, maximumSignificantDigits: 10 }) });
                      }}>⇄</button>
                    </div>
                  </Field>
                )}
                {(isSol || id === "eth") && (
                  <Field label="Opening market cap" hint={quote}><input inputMode="decimal" value={m.start} onChange={(e) => setM({ start: e.target.value })} /></Field>
                )}
                {id === "bnb" && <Field label="Opening market cap" hint="set by Genius"><input value="6 BNB" disabled /></Field>}
                <Field label="Your first buy" hint={quote}><input inputMode="decimal" value={m.devBuy} placeholder="0" onChange={(e) => setM({ devBuy: e.target.value })} /></Field>
              </div>
              <p className="fine">
                {isSol && startOk ? `Moves to Meteora DAMM v2 near ${num(start * MIGRATION_MULTIPLE)} SOL market cap. Creating the curve costs a little extra rent.` : null}
                {id === "eth" ? "Gas on Ethereum can cost far more than the launch fee. Check your wallet before signing." : null}
                {id === "bnb" ? "Price, supply and fees are Genius's own. There is nothing to configure." : null}
              </p>
              <details>
                <summary>Advanced</summary>
                <div className="grid2">
                  <Field label="Slippage" hint="%"><input inputMode="decimal" value={m.slippage} onChange={(e) => setM({ slippage: e.target.value })} /></Field>
                  <Field label="Fee wallet" hint="blank = you"><input value={m.payout} spellCheck={false} disabled={id === "eth" && d.holderRewards} onChange={(e) => setM({ payout: e.target.value })} /></Field>
                  {id === "base" && <Field label="Referrer" hint="optional"><input value={d.referrer} spellCheck={false} onChange={(e) => set({ referrer: e.target.value })} /></Field>}
                </div>
                {id === "eth" && (
                  <label className="check"><input type="checkbox" checked={d.holderRewards} onChange={(e) => set({ holderRewards: e.target.checked })} /> Pay the 70% creator fee share to all holders instead (cannot be changed later)</label>
                )}
              </details>
            </div>
          )}

          {at === 2 && (
            <div className="step">
              <div className="pick">
                <button type="button" className={mode === "burner" ? "on" : ""} onClick={() => setMode("burner")}>Burner key</button>
                <button type="button" className={mode === "browser" ? "on" : ""} onClick={() => setMode("browser")}>Browser wallet</button>
              </div>
              {mode === "browser" && <ConnectedWallet family={isSol ? "sol" : "evm"} />}
              {mode === "burner" && (
                <Field label={isSol ? "Solana secret key" : "Burner private key"} hint="kept in memory only">
                  <input type="password" autoComplete="off" spellCheck={false} value={key} placeholder={isSol ? "base58 or [byte array]" : field("inPk") ? "using the key from Wallet & Pool" : "0x…"}
                    onChange={(e) => setKeys((k) => (isSol ? { ...k, sol: e.target.value } : { ...k, evm: e.target.value }))} />
                </Field>
              )}
              <div className="inline">
                <button type="button" className="mini" onClick={() => void checkBalance()}>Check balance</button>
                <span className="fine">{balance}</span>
              </div>
              <Field label="Pinata JWT" hint="pins your logo to IPFS, never saved">
                <div className="with-btn">
                  <input type="password" autoComplete="off" spellCheck={false} value={jwt} placeholder="eyJhbGciOi…" onChange={(e) => { setJwt(e.target.value); setJwtState(""); }} />
                  <button type="button" disabled={!jwt.trim()} onClick={async () => {
                    setJwtState("testing…");
                    try { await testJwt(jwt.trim()); setJwtState("✓ key works"); } catch (e) { setJwtState(errorText(e)); }
                  }}>Test</button>
                </div>
              </Field>
              <p className="fine">{jwtState || <>Create one at <a href="https://app.pinata.cloud/developers/api-keys" target="_blank" rel="noreferrer">app.pinata.cloud → API keys</a>.</>}</p>
              <details>
                <summary>RPC endpoint</summary>
                <Field label={`${net.chain} RPC`} hint="blank = default"><input value={d.rpcs[id]} spellCheck={false} placeholder={net.rpc} onChange={(e) => set({ rpcs: { ...d.rpcs, [id]: e.target.value } })} /></Field>
              </details>
            </div>
          )}

          {at === 3 && (
            <div className="step">
              <dl className="review">
                <dt>Coin</dt><dd>{d.name} (${d.symbol})</dd>
                {summary.map(([k, v]) => <div key={k} className="pair-row"><dt>{k}</dt><dd>{v}</dd></div>)}
                <dt>Wallet</dt><dd>{mode === "burner" ? "burner key" : "browser wallet"}</dd>
              </dl>
              <p className="warnline">Real, irreversible transactions on {net.chain} mainnet. Network fees are extra. Try a small first buy before anything bigger.{id === "eth" ? " Sender's contracts are not audited." : ""}</p>
              <button type="button" className="btn btn-start" onClick={() => void run()}>{busy ? "Launching…" : `Launch on ${net.chain}`}</button>
            </div>
          )}

          {error && <p className="errline" role="alert">{error}</p>}
          <div className="wiz-nav">
            <button type="button" className="mini" disabled={at === 0} onClick={() => go(at - 1)}>← Back</button>
            {at < 3 && <button type="button" className="mini solid" onClick={() => go(at + 1)}>Next: {WIZARD[at + 1]} →</button>}
          </div>
        </fieldset>

        <aside className="card glass lp-side">
          <div className="token">
            {image ? <img src={image.url} alt="" /> : <span>?</span>}
            <div><b>{d.name || "Your coin"}</b><em>${d.symbol || "TICKER"}</em></div>
          </div>
          <dl className="review">
            {summary.map(([k, v]) => <div key={k} className="pair-row"><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {curve && <CurveChart curve={curve.points} buy={estimate} unit={pairSym} />}
          {id === "base" && (
            <button type="button" className="pair-lock" onClick={() => void navigator.clipboard.writeText(PAIR_TOKEN)} title="Copy the pair token address">
              <span>🔒 Locked pair</span><code>{PAIR_TOKEN}</code>
            </button>
          )}
          {result && (
            <div className="success">
              <b>Live on {NETWORKS[result.network].chain}</b>
              <code>{result.coin}</code>
              <div className="links">
                <button type="button" onClick={() => void navigator.clipboard.writeText(result.coin)}>Copy</button>
                {NETWORKS[result.network].links(result.coin).map(([label, href]) => <a key={label} href={href} target="_blank" rel="noreferrer">{label} ↗</a>)}
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

export default memo(CreatePage);
