import { memo, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { createPortal } from "react-dom";
import { ethers } from "ethers";
import { BUY_HOOK, DEFAULT_START_PRICE, PAIR_FALLBACK_SYMBOL, PAIR_TOKEN, TOKEN_ABI, ZORA_FACTORY } from "../zora/config";
import { priceToTick, tickToPrice, TOTAL_SUPPLY, walk } from "../zora/curve";
import { launchCoin, pinMetadata, type LaunchForm, type LaunchResult, type LaunchStep } from "../zora/launch";
import { testJwt } from "../zora/pinata";
import { num, usd, useMarket } from "../zora/market";
import { gateway, saveLaunch } from "../zora/history";
import { errorText, getSigner, type WalletMode } from "../zora/wallet";
import CurveChart from "./CurveChart";
import { forge } from "./forgeEvents";

const CATEGORIES = ["meme", "art", "music", "gaming", "tech", "ai", "community"];
const STEPS: [LaunchStep, string][] = [
  ["pin", "Pin logo & metadata"],
  ["wallet", "Connect wallet"],
  ["approve", "Approve dev buy"],
  ["simulate", "Simulate on-chain"],
  ["send", "Send launch"],
  ["confirm", "Confirm on Base"],
];
const DRAFT = "ct_coin_draft";

type Draft = {
  name: string; symbol: string; description: string; category: string; website: string; twitter: string;
  priceMode: "price" | "mcap"; startValue: string; devBuy: string; slippage: string; payout: string; referrer: string;
};

const EMPTY: Draft = {
  name: "", symbol: "", description: "", category: "meme", website: "", twitter: "",
  priceMode: "price", startValue: DEFAULT_START_PRICE, devBuy: "1", slippage: "5", payout: "", referrer: "",
};

function loadDraft(): Draft {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(DRAFT) || "{}") };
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

function CreatePage() {
  const market = useMarket();
  const [d, setD] = useState<Draft>(loadDraft);
  const [image, setImage] = useState<{ file: File; url: string; thumb: string } | null>(null);
  const [media, setMedia] = useState<File | null>(null);
  const [jwt, setJwt] = useState("");
  const [reveal, setReveal] = useState(false);
  const [jwtState, setJwtState] = useState("");
  const [mode, setMode] = useState<WalletMode>("burner");
  const [balance, setBalance] = useState<{ text: string; value: number | null }>({ text: "not checked", value: null });
  const [error, setError] = useState("");
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<LaunchStep | null>(null);
  const [tx, setTx] = useState("");
  const [result, setResult] = useState<LaunchResult | null>(null);
  const [over, setOver] = useState(false);
  const pinned = useRef<{ key: string; uri: string } | null>(null);
  const pairSym = market.pair?.symbol ?? PAIR_FALLBACK_SYMBOL;

  const set = (p: Partial<Draft>) => setD((v) => ({ ...v, ...p }));
  useEffect(() => localStorage.setItem(DRAFT, JSON.stringify(d)), [d]);

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [busy]);

  // numbers derived from the start price and dev buy
  const value = Number(d.startValue);
  const price = d.priceMode === "price" ? value : value / TOTAL_SUPPLY;
  const priceOk = isFinite(price) && price >= 1e-15 && price <= 1e6;
  const startTick = priceOk ? priceToTick(price) : 0;
  const actual = priceOk ? tickToPrice(startTick) : 0;
  const dev = Math.max(0, Number(d.devBuy) || 0);
  const curve = useMemo(() => (priceOk ? walk(startTick) : null), [priceOk, startTick]);
  const buy = useMemo(() => (priceOk && dev > 0 ? walk(startTick, dev) : null), [priceOk, startTick, dev]);
  const pairUsd = market.pair?.price;
  const mcap = actual * TOTAL_SUPPLY;
  const devPct = buy ? (buy.coins / TOTAL_SUPPLY) * 100 : 0;

  // keep the same market when changing how it is typed: mcap = price × supply
  const switchMode = (priceMode: Draft["priceMode"]) => {
    if (priceMode === d.priceMode) return;
    const next = priceMode === "mcap" ? value * TOTAL_SUPPLY : value / TOTAL_SUPPLY;
    const text = isFinite(next) && next > 0 ? next.toLocaleString("en-US", { useGrouping: false, maximumSignificantDigits: 10 }) : d.startValue;
    set({ priceMode, startValue: text });
  };

  useEffect(() => {
    if (!review) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setReview(false);
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [review]);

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

  const checkBalance = async () => {
    setBalance({ text: "checking…", value: null });
    try {
      const { signer, address } = await getSigner(mode);
      const token = new ethers.Contract(PAIR_TOKEN, TOKEN_ABI, signer);
      const [b, eth] = await Promise.all([token.balanceOf(address), signer.getBalance()]);
      const v = Number(ethers.utils.formatEther(b));
      setBalance({ text: `${num(v)} ${pairSym} · ${Number(ethers.utils.formatEther(eth)).toFixed(5)} ETH gas`, value: v });
    } catch (e) {
      setBalance({ text: errorText(e), value: null });
    }
  };

  const problems = () => {
    if (!image) return "Upload a logo.";
    if (!d.name.trim()) return "Enter a coin name.";
    if (!d.symbol.trim()) return "Enter a ticker.";
    if (!jwt.trim()) return "Paste your Pinata JWT so the logo can be pinned.";
    if (!priceOk) return "The starting market cap value is out of range.";
    if (d.devBuy && !/^\d*\.?\d{0,18}$/.test(d.devBuy)) return "The dev buy must be a plain number.";
    const slip = Number(d.slippage);
    if (!(slip >= 0 && slip <= 50)) return "Slippage must be between 0 and 50%.";
    for (const [label, a] of [["Payout", d.payout], ["Referrer", d.referrer]])
      if (a.trim() && !ethers.utils.isAddress(a.trim())) return `${label} address is not valid.`;
    if (mode === "burner" && !(document.getElementById("inPk") as HTMLInputElement | null)?.value.trim()) return "Paste a burner key in Wallet & Pool, or pick Browser wallet.";
    if (document.getElementById("stStatus")?.textContent === "running") return "A cycle run is using the wallet. Wait for it to finish.";
    return "";
  };

  const openReview = () => {
    const p = problems();
    setError(p);
    if (!p) setReview(true);
  };

  const run = async () => {
    setReview(false);
    setBusy(true);
    setError("");
    setTx("");
    setResult(null);
    forge({ type: "start", name: d.name.trim(), symbol: d.symbol.trim(), pair: pairSym, logo: image!.url, devBuy: d.devBuy || "0" });
    let sent = "";
    try {
      const form: LaunchForm = {
        name: d.name.trim(), symbol: d.symbol.trim(), description: d.description.trim(), image: image!.file, media,
        website: d.website.trim(), twitter: d.twitter.trim(), category: d.category, startTick,
        devBuy: d.devBuy || "0", slippage: Number(d.slippage), payout: d.payout.trim(), referrer: d.referrer.trim(),
      };
      setStep("pin");
      // a retry with the same content reuses the earlier pin
      const key = JSON.stringify([form.name, form.symbol, form.description, form.website, form.twitter, form.category, image!.file.name, image!.file.size, image!.file.lastModified, media?.name, media?.size, media?.lastModified]);
      if (pinned.current?.key !== key) pinned.current = { key, uri: await pinMetadata(jwt.trim(), form) };
      const out = await launchCoin(form, pinned.current.uri, mode, (s, detail) => {
        setStep(s);
        if (detail) setTx(detail);
        if (detail && (s === "confirm" || s === "done")) sent = detail;
        forge({ type: "step", step: s, tx: detail });
      });
      setResult(out);
      void saveLaunch({
        coin: out.coin, tx: out.tx, name: form.name, symbol: form.symbol, image: image!.thumb, creator: out.creator,
        startPrice: actual.toPrecision(4), devBuy: form.devBuy, bought: out.bought, at: Date.now(),
      });
      forge({ type: "done", coin: out.coin, tx: out.tx, bought: out.bought });
    } catch (e) {
      const message = sent ? `${errorText(e)} — the transaction was already sent. Check it on BaseScan before trying again.` : errorText(e);
      setError(message);
      forge({ type: "error", message, tx: sent || undefined });
    }
    setBusy(false);
  };

  const at = STEPS.findIndex(([s]) => s === step);

  return (
    <section className="page" id="page-create">
      <header className="portal">
        <div className="portal-copy">
          <div className="pill"><span className="pulse-dot" />ZORA FACTORY · BASE</div>
          <h1>Zora <span className="grad">Portal</span></h1>
          <p>Forge a coin through Zora&apos;s factory. Every coin launched here is matched with <b>{pairSym}</b>, and your dev buy lands in the same transaction.</p>
          <div className="portal-actions">
            <button type="button" className="btn btn-ghost" data-setup="">⚙ Wallet &amp; RPC</button>
            <button type="button" className="btn btn-sim" disabled={busy} onClick={() => forge({ type: "start", name: d.name || "Demo coin", symbol: d.symbol || "DEMO", pair: pairSym, logo: image?.url, devBuy: d.devBuy, preview: true })}>▶ Preview 3D build</button>
          </div>
          <button type="button" className="pair-lock" onClick={() => void navigator.clipboard.writeText(PAIR_TOKEN)} title="Copy the pair token address">
            <span>🔒 Locked pair</span><code>{PAIR_TOKEN}</code>
          </button>
        </div>
        <div className="gate" aria-hidden="true">
          <i /><i /><i />
          <div className="gate-core">{image ? <img src={image.url} alt="" /> : <span>?</span>}</div>
          <div className="gate-pair">{pairSym.slice(0, 3).toUpperCase()}</div>
        </div>
      </header>

      <div className="forge">
        <fieldset className="forge-form" disabled={busy}>
          <div className="card glass">
            <h2><span className="ic">1</span> Logo &amp; media</h2>
            <label
              className={`dropzone ${over ? "over" : ""} ${image ? "has" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={drop}
            >
              {image ? <img src={image.url} alt="Logo preview" /> : <span className="dz-icon">⬆</span>}
              <span><b>{image ? image.file.name : "Drop your logo here"}</b><small>{image ? `${(image.file.size / 1024).toFixed(0)} KB · click to replace` : "PNG, JPG, GIF, WEBP or SVG · up to 10 MB"}</small></span>
              <input type="file" accept="image/*" onChange={(e) => pickImage(e.target.files?.[0])} />
            </label>

            <label htmlFor="cMedia">Media config <em>· optional video, audio or art shown on the coin (max 50 MB)</em></label>
            <input
              id="cMedia"
              type="file"
              accept="video/*,audio/*,image/*,text/html,model/gltf-binary"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                if (f && f.size > 50 * 1024 * 1024) { e.target.value = ""; return setError("Media must be under 50 MB."); }
                setMedia(f);
              }}
            />
            <p className="fine">content.mime: <code>{media?.type || image?.file.type || "—"}</code>{media ? " · sent as animation_url" : " · logo used as content"}</p>

            <label htmlFor="cJwt">Pinata JWT <em>· pins the logo to IPFS, never saved</em></label>
            <div className="with-btn">
              <input id="cJwt" type={reveal ? "text" : "password"} value={jwt} autoComplete="off" spellCheck={false} placeholder="eyJhbGciOi…" onChange={(e) => { setJwt(e.target.value); setJwtState(""); }} />
              <button type="button" onClick={() => setReveal(!reveal)}>{reveal ? "Hide" : "Show"}</button>
              <button type="button" disabled={!jwt.trim()} onClick={async () => {
                setJwtState("testing…");
                try { await testJwt(jwt.trim()); setJwtState("✓ key works"); } catch (e) { setJwtState(errorText(e)); }
              }}>Test</button>
            </div>
            <p className="fine">{jwtState || <>Create one at <a href="https://app.pinata.cloud/developers/api-keys" target="_blank" rel="noreferrer">app.pinata.cloud → API keys</a>.</>}</p>
          </div>

          <div className="card glass">
            <h2><span className="ic">2</span> Coin details</h2>
            <div className="row2">
              <div><label htmlFor="cName">Name</label><input id="cName" value={d.name} maxLength={64} placeholder="Neon Rider" onChange={(e) => set({ name: e.target.value })} /></div>
              <div><label htmlFor="cSym">Ticker</label><input id="cSym" value={d.symbol} maxLength={16} placeholder="NEON" onChange={(e) => set({ symbol: e.target.value.replace(/\s/g, "") })} /></div>
            </div>
            <label htmlFor="cDesc">Description</label>
            <textarea id="cDesc" rows={3} maxLength={1000} value={d.description} placeholder="What is this coin about?" onChange={(e) => set({ description: e.target.value })} />
            <label>Category</label>
            <div className="pick">
              {CATEGORIES.map((c) => <button type="button" key={c} className={d.category === c ? "on" : ""} onClick={() => set({ category: c })}>{c}</button>)}
            </div>
            <div className="row2">
              <div><label htmlFor="cWeb">Website</label><input id="cWeb" value={d.website} placeholder="https://" onChange={(e) => set({ website: e.target.value })} /></div>
              <div><label htmlFor="cTw">X / Twitter</label><input id="cTw" value={d.twitter} placeholder="@handle" onChange={(e) => set({ twitter: e.target.value })} /></div>
            </div>
          </div>

          <div className="card glass">
            <h2><span className="ic">3</span> Market &amp; dev buy</h2>
            <label htmlFor="cStart">
              Starting MCAP setting
              <span className="pick mini">
                <button type="button" className={d.priceMode === "price" ? "on" : ""} onClick={() => switchMode("price")}>per coin</button>
                <button type="button" className={d.priceMode === "mcap" ? "on" : ""} onClick={() => switchMode("mcap")}>total mcap</button>
              </span>
            </label>
            <div className="with-btn">
              <input id="cStart" value={d.startValue} inputMode="decimal" onChange={(e) => set({ startValue: e.target.value })} />
              <button type="button" onClick={() => set({ priceMode: "price", startValue: DEFAULT_START_PRICE })}>Default</button>
            </div>
            <p className="fine">{priceOk ? <>Opens at <b>{actual.toPrecision(4)}</b> {pairSym} per coin · fully diluted <b>{num(mcap)}</b> {pairSym}{pairUsd ? <> ≈ {usd(mcap * pairUsd)}</> : null}</> : "Enter a positive number."}</p>

            <label htmlFor="cDev">Dev buy <em>· paid in {pairSym}</em></label>
            <input id="cDev" value={d.devBuy} inputMode="decimal" placeholder="0" onChange={(e) => set({ devBuy: e.target.value })} />
            <div className="pick">
              {["1", "10", "100", "1000"].map((v) => <button type="button" key={v} className={d.devBuy === v ? "on" : ""} onClick={() => set({ devBuy: v })}>{v}</button>)}
              {balance.value !== null && [25, 50, 100].map((p) => <button type="button" key={p} onClick={() => set({ devBuy: String(Math.floor(balance.value! * p * 100) / 10000) })}>{p}%</button>)}
            </div>
            <p className="fine">
              {buy ? <>You get about <b>{num(buy.coins)}</b> coins (<b>{devPct.toFixed(2)}%</b> of supply). Price moves to {buy.endPrice.toPrecision(3)}.</> : "No dev buy. Bots face a 99% fee that fades over 10 seconds."}
            </p>
            {devPct > 20 && <p className="warnline">⚠ You would hold {devPct.toFixed(0)}% of supply. Buyers often treat that as a rug risk.</p>}

            <label>Wallet</label>
            <div className="pick">
              <button type="button" className={mode === "burner" ? "on" : ""} onClick={() => { setMode("burner"); setBalance({ text: "not checked", value: null }); }}>Burner key</button>
              <button type="button" className={mode === "browser" ? "on" : ""} onClick={() => { setMode("browser"); setBalance({ text: "not checked", value: null }); }}>Browser wallet</button>
              <button type="button" onClick={() => void checkBalance()}>↻ Balance</button>
            </div>
            <p className="fine">{balance.text}</p>

            <details>
              <summary>Advanced: slippage, payout, referrer</summary>
              <label htmlFor="cSlip">Dev buy slippage %</label>
              <input id="cSlip" value={d.slippage} inputMode="decimal" onChange={(e) => set({ slippage: e.target.value })} />
              <label htmlFor="cPay">Creator rewards go to <em>· blank = your wallet</em></label>
              <input id="cPay" value={d.payout} placeholder="0x…" spellCheck={false} onChange={(e) => set({ payout: e.target.value })} />
              <label htmlFor="cRef">Platform referrer <em>· earns part of every trade fee, permanent</em></label>
              <input id="cRef" value={d.referrer} placeholder="0x… (optional)" spellCheck={false} onChange={(e) => set({ referrer: e.target.value })} />
            </details>
          </div>
        </fieldset>

        <aside className="forge-side">
          <div className="card glass post">
            <div className="post-head"><span className="post-av" /><b>you</b><small>preview · now</small></div>
            <div className="post-art">
              {media?.type.startsWith("video/") ? <MediaPreview file={media} /> : image ? <img src={image.url} alt="" /> : <span>your logo</span>}
            </div>
            <div className="post-body">
              <h3>{d.name || "Coin name"} <em>${d.symbol || "TICKER"}</em></h3>
              <p>{d.description || "Your description shows here."}</p>
              <div className="post-stats">
                <div><label>Market cap</label><b>{pairUsd && priceOk ? usd((buy?.endPrice ?? actual) * TOTAL_SUPPLY * pairUsd) : "—"}</b></div>
                <div><label>Pair</label><b>{pairSym}</b></div>
                <div><label>Supply</label><b>1B</b></div>
              </div>
            </div>
          </div>

          <div className="card glass">
            <h2><span className="ic">📈</span> Launch curve</h2>
            {curve ? <CurveChart curve={curve.points} buy={buy ? buy.coins : 0} unit={pairSym} /> : <p className="fine">Set a valid starting value to see the curve.</p>}
            <p className="fine">1B supply: 99% goes into the pool and 1% to you as creator. 1% trade fee.</p>
          </div>

          <div className="card glass">
            <h2><span className="ic">🚀</span> Launch</h2>
            <button className="btn btn-start" onClick={openReview} disabled={busy}>{busy ? "Launching…" : "Review & launch coin"}</button>
            {step && (
              <ol className="steps-list">
                {STEPS.map(([id, label], i) => {
                  const done = step === "done" || i < at;
                  return <li key={id} className={done ? "done" : i === at ? (busy ? "now" : "fail") : ""}><i>{done ? "✓" : i + 1}</i>{label}</li>;
                })}
              </ol>
            )}
            {error && <p className="errline" role="alert">{error}</p>}
            {tx && !result && <p className="fine"><a href={`https://basescan.org/tx/${tx}`} target="_blank" rel="noreferrer">View transaction ↗</a></p>}
            {result && (
              <div className="success">
                <b>Coin is live 🎉</b>
                <code>{result.coin}</code>
                {Number(result.bought) > 0 && <span>Dev buy received {num(Number(result.bought))} coins</span>}
                <div className="links">
                  <button type="button" onClick={() => void navigator.clipboard.writeText(result.coin)}>Copy address</button>
                  <a href={`https://zora.co/coin/base:${result.coin}`} target="_blank" rel="noreferrer">Zora ↗</a>
                  <a href={`https://basescan.org/tx/${result.tx}`} target="_blank" rel="noreferrer">BaseScan ↗</a>
                  <a href={`https://dexscreener.com/base/${result.coin}`} target="_blank" rel="noreferrer">Chart ↗</a>
                  <a href={gateway(result.uri)} target="_blank" rel="noreferrer">Metadata ↗</a>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {review && createPortal(
        <div className="modal-back" onClick={() => setReview(false)}>
          <div className="modal hud" role="dialog" aria-modal="true" aria-labelledby="forgeTitle" onClick={(e) => e.stopPropagation()}>
            <h2 id="forgeTitle">Launch ${d.symbol}?</h2>
            <div className="modal-grid">
              {([
                ["Name", d.name], ["Paired with", pairSym], ["Start per coin", actual.toPrecision(4)],
                ["Fully diluted", `${num(mcap)} ${pairSym}`], ["Dev buy", `${dev} ${pairSym}`], ["You receive", buy ? `≈ ${num(buy.coins)}` : "1% creator share"],
              ] as const).map(([k, v]) => <div key={k}><label>{k}</label><b>{v}</b></div>)}
            </div>
            <p>
              This sends real, irreversible transactions on Base{dev > 0 ? ": an exact-amount approval, then the launch" : ""}. Gas is paid in ETH. The logo and metadata become public on IPFS.
            </p>
            <p className="fine">Factory {ZORA_FACTORY.slice(0, 10)}… · buy hook {BUY_HOOK.slice(0, 10)}…</p>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setReview(false)} autoFocus>Cancel</button>
              <button className="btn btn-start" onClick={() => void run()}>Confirm &amp; launch</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </section>
  );
}

function MediaPreview({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url ? <video src={url} autoPlay muted loop playsInline /> : null;
}

export default memo(CreatePage);
