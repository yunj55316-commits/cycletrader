import { useEffect, useRef, useState } from "react";
import { ForgeScene } from "../scene/ForgeScene";
import { NETWORKS } from "../launch/networks";
import type { LaunchStep } from "../launch/types";
import type { ForgeEvent } from "./forgeEvents";
import { playSound } from "./sound";
import ChainLogo from "./ChainLogo";
import Logo from "./Logo";

type Start = Extract<ForgeEvent, { type: "start" }>;
type Line = { at: string; text: string; kind: "" | "step" | "ok" | "err" };
type Show = Start & { id: number; step: LaunchStep; lines: Line[]; tx?: string; coin?: string; bought?: string; error?: string };

const ORDER: LaunchStep[] = ["pin", "wallet", "approve", "simulate", "send", "confirm", "done"];
const TARGET: Record<LaunchStep, number> = { pin: 0.9, wallet: 1.25, approve: 1.4, simulate: 1.9, send: 2.45, confirm: 2.85, done: 4 };
const TITLES: Record<LaunchStep, string> = {
  pin: "Cut the blank",
  wallet: "Call the wallet",
  approve: "Unlock",
  simulate: "Scan",
  send: "Build",
  confirm: "Forge",
  done: "Match locked",
};
/** Preview timings in milliseconds. */
const PREVIEW: [number, LaunchStep][] = [[1800, "wallet"], [3400, "approve"], [5000, "simulate"], [6800, "send"], [8400, "confirm"], [10400, "done"]];

const line = (text: string, kind: Line["kind"] = ""): Line => ({ at: new Date().toLocaleTimeString("en-GB"), text, kind });

export default function ForgeCutscene() {
  const [show, setShow] = useState<Show | null>(null);
  const [hidden, setHidden] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const scene = useRef<ForgeScene | null>(null);
  const timers = useRef<number[]>([]);
  const serial = useRef(0);

  useEffect(() => {
    const clear = () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
    const sound = (type: "buy" | "done" | "error") => localStorage.getItem("cj_sound") === "1" && playSound(type);
    const move = (step: LaunchStep, tx?: string) => {
      if (step === "send") sound("buy");
      setShow((s) => s && { ...s, step, tx: tx ?? s.tx, lines: s.step === step ? s.lines : [...s.lines, line(`▶ ${TITLES[step]}`, "step")] });
    };
    const add = (text: string, kind: Line["kind"] = "") => setShow((s) => s && { ...s, lines: [...s.lines, line(text, kind)] });
    const onForge = (e: Event) => {
      const d = (e as CustomEvent<ForgeEvent>).detail;
      if (d.type === "start") {
        clear();
        setHidden(false);
        const net = NETWORKS[d.network];
        setShow({
          ...d, id: ++serial.current, step: "pin",
          lines: [line(`crypto-junkie@${net.chain.toLowerCase().replace(" ", "-")} $ launch ${d.symbol} --via "${net.venue}"`), line(`▶ ${TITLES.pin}`, "step")],
        });
        if (d.preview)
          timers.current = [
            ...PREVIEW.map(([ms, step]) => window.setTimeout(() => (move(step), step === "done" && sound("done")), ms)),
            ...net.rules.map((r, i) => window.setTimeout(() => add(`rule: ${r}`), 900 + i * 1500)),
          ];
      } else if (d.type === "step") {
        // "done" arrives separately, with the coin address
        if (d.step !== "done") move(d.step, d.tx);
        if (d.tx) add(`tx ${d.tx.slice(0, 22)}…`);
      } else if (d.type === "log") {
        add(d.text);
      } else if (d.type === "done") {
        sound("done");
        setHidden(false);
        setShow((s) => s && { ...s, step: "done", coin: d.coin, tx: d.tx, bought: d.bought, lines: [...s.lines, line(`coin ${d.coin}`, "ok"), line("✓ launch complete", "ok")] });
      } else {
        sound("error");
        setHidden(false);
        setShow((s) => s && { ...s, error: d.message, tx: d.tx ?? s.tx, lines: [...s.lines, line(`✕ ${d.message}`, "err")] });
      }
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setHidden(true);
    addEventListener("ct-forge", onForge);
    addEventListener("keydown", onKey);
    return () => {
      clear();
      removeEventListener("ct-forge", onForge);
      removeEventListener("keydown", onKey);
    };
  }, []);

  const open = !!show && !hidden;
  const id = show?.id;

  useEffect(() => {
    if (!show || !canvas.current) return;
    try {
      scene.current = new ForgeScene(canvas.current, show.symbol, show.pair, show.logo);
    } catch (e) {
      console.warn("WebGL unavailable", e);
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
    // one scene per launch; it stays alive while minimised
  }, [id]);

  useEffect(() => {
    if (!show || !scene.current) return;
    scene.current.target = TARGET[show.step];
    if (show.error) scene.current.fail();
  }, [show]);

  useEffect(() => {
    feed.current?.scrollTo({ top: feed.current.scrollHeight, behavior: "smooth" });
  }, [show?.lines.length, hidden]);

  useEffect(() => {
    dispatchEvent(new CustomEvent("ct-pause", { detail: open }));
  }, [open]);

  if (!show) return null;

  const net = NETWORKS[show.network];
  const done = show.step === "done";
  const over = !!show.error || done;
  const at = ORDER.indexOf(show.step);
  const title = show.error ? "Build failed" : show.preview && done ? "Preview complete" : TITLES[show.step];
  const detail = show.error ?? (show.preview && done ? "That is the full flow. Nothing was signed, sent or uploaded, and no coin exists." : net.detail[show.step]);
  const close = () => {
    timers.current.forEach(clearTimeout);
    setShow(null);
  };

  return (
    <>
      {hidden && (
        <button className="forge-dock" onClick={() => setHidden(false)}>
          <b>{title}</b>
          <small>${show.symbol} on {net.chain} · tap to expand</small>
        </button>
      )}
      <div className={`cutscene ${show.error ? "failed" : show.step}`} style={{ "--accent": net.color } as React.CSSProperties} hidden={hidden} role="dialog" aria-modal="true" aria-label="Coin launch">
        <canvas key={show.id} ref={canvas} aria-hidden="true" />
        <div className="cs-bars" aria-hidden="true" />
        <Logo full className="cs-watermark" />
        <div key={`${show.id}-${show.step}`} className="cs-flash" aria-hidden="true" />
        {/* brand sting: plays over the first moment of every launch, never blocks clicks */}
        <div key={`sting-${show.id}`} className="cs-sting" aria-hidden="true">
          <Logo full />
          <small>presents ${show.symbol}</small>
        </div>
        {done && !show.error && <Logo full className="cs-stamp" />}
        <header>
          <Logo className="cs-logo" />
          <span className={`cs-badge ${show.preview ? "preview" : ""}`}>{show.preview ? "PREVIEW · NOTHING IS SENT" : `LIVE · ${net.chain.toUpperCase()} MAINNET`}</span>
          <span className="cs-venue"><ChainLogo id={show.network} />{net.venue} · powered by {net.engine}</span>
          <button onClick={over ? close : () => setHidden(true)}>{over ? "Close ✕" : "Hide ⤡"}</button>
        </header>
        <div className="cs-progress" aria-hidden="true"><i style={{ width: `${((done ? 7 : at + 0.5) / 7) * 100}%` }} /></div>

        <ol className="cs-rail">
          {ORDER.map((s, i) => {
            const state = done || i < at ? "done" : i === at ? (show.error ? "fail" : "now") : "";
            return (
              <li key={s} className={state}>
                <i>{state === "done" ? "✓" : state === "fail" ? "!" : i + 1}</i>
                <span>{TITLES[s]}</span>
              </li>
            );
          })}
        </ol>

        <section className="cs-panel">
          <div key={title} className="cs-title" aria-live="polite">
            <small>Step {Math.min(at + 1, 7)} of 7 · ${show.symbol} × {show.pair}{Number(show.devBuy) > 0 ? ` · first buy ${show.devBuy}` : ""}</small>
            <h2 data-text={title}>{title}</h2>
            <p>{detail}</p>
          </div>
          <div className="cs-console">
            <div className="cs-console-head"><i /><i /><i /><span>launch console</span></div>
            <div className="cs-feed" ref={feed}>
              {show.lines.map((l, i) => (
                <div key={i} className={`cs-line ${l.kind}`}><time>{l.at}</time><span>{l.text}</span></div>
              ))}
              {!over && <div className="cs-line"><span className="cs-caret">█</span></div>}
            </div>
          </div>
          {show.coin && (
            <div className="cs-result">
              <code>{show.coin}</code>
              <div className="links">
                <button onClick={() => void navigator.clipboard.writeText(show.coin!)}>Copy address</button>
                {net.links(show.coin).map(([label, href]) => <a key={label} href={href} target="_blank" rel="noreferrer">{label} ↗</a>)}
              </div>
            </div>
          )}
          <div className="cs-foot">
            {show.tx && <a className="cs-tx" href={net.tx(show.tx)} target="_blank" rel="noreferrer">View transaction ↗</a>}
            {over && <button className="btn btn-primary" onClick={close}>{show.error ? "Back to the portal" : "Done"}</button>}
          </div>
        </section>
      </div>
    </>
  );
}
