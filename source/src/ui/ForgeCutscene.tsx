import { useEffect, useRef, useState } from "react";
import { ForgeScene } from "../scene/ForgeScene";
import type { LaunchStep } from "../zora/launch";
import type { ForgeEvent } from "./forgeEvents";
import { playSound } from "./sound";

type Start = Extract<ForgeEvent, { type: "start" }>;
type Show = Start & { id: number; step: LaunchStep; tx?: string; coin?: string; bought?: string; error?: string };

const TARGET: Record<LaunchStep, number> = { pin: 0.9, wallet: 1.25, approve: 1.4, simulate: 1.9, send: 2.45, confirm: 2.85, done: 4 };
const STAGE: Record<LaunchStep, number> = { pin: 0, wallet: 1, approve: 1, simulate: 1, send: 2, confirm: 2, done: 3 };
const STAGES = ["Cut", "Scan", "Build", "Match"];
const TITLES: Record<LaunchStep, [string, string]> = {
  pin: ["CUTTING THE BLANK", "Pinning the logo and metadata to IPFS."],
  wallet: ["CALLING THE WALLET", "Connecting to Base."],
  approve: ["UNLOCKING THE PAIR", "Approving exactly the dev-buy amount. Confirm in your wallet."],
  simulate: ["SCANNING", "Running the launch on-chain first, without sending it."],
  send: ["BUILDING", "Sending the launch transaction."],
  confirm: ["FORGING", "Sent. Waiting for Base to confirm."],
  done: ["MATCH LOCKED", "Your coin is live and paired."],
};
/** Preview timings in milliseconds. */
const PREVIEW: [number, LaunchStep][] = [[2600, "simulate"], [5200, "send"], [6800, "confirm"], [9200, "done"]];

export default function ForgeCutscene() {
  const [show, setShow] = useState<Show | null>(null);
  const [hidden, setHidden] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ForgeScene | null>(null);
  const timers = useRef<number[]>([]);
  const serial = useRef(0);

  useEffect(() => {
    const clear = () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
    const sound = (type: "buy" | "done" | "error") => localStorage.getItem("cj_sound") === "1" && playSound(type);
    const onForge = (e: Event) => {
      const d = (e as CustomEvent<ForgeEvent>).detail;
      if (d.type === "start") {
        clear();
        setHidden(false);
        setShow({ ...d, id: ++serial.current, step: "pin" });
        if (d.preview)
          timers.current = PREVIEW.map(([ms, step]) =>
            window.setTimeout(() => {
              setShow((s) => s && { ...s, step });
              if (step === "send") sound("buy");
              if (step === "done") sound("done");
            }, ms),
          );
      } else if (d.type === "step") {
        // "done" arrives separately, with the coin address
        if (d.step === "done") return;
        if (d.step === "send") sound("buy");
        setShow((s) => s && { ...s, step: d.step, tx: d.tx ?? s.tx });
      } else if (d.type === "done") {
        sound("done");
        setHidden(false);
        setShow((s) => s && { ...s, step: "done", coin: d.coin, tx: d.tx, bought: d.bought });
      } else {
        sound("error");
        setHidden(false);
        setShow((s) => s && { ...s, error: d.message, tx: d.tx });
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
    dispatchEvent(new CustomEvent("ct-pause", { detail: open }));
  }, [open]);

  if (!show) return null;

  const over = !!show.error || show.step === "done";
  const [title, line] = show.error ? ["BUILD FAILED", show.error] : TITLES[show.step];
  const at = STAGE[show.step];
  const close = () => {
    timers.current.forEach(clearTimeout);
    setShow(null);
  };

  return (
    <>
      {hidden && (
        <button className="forge-dock" onClick={() => setHidden(false)}>
          <b>{title}</b>
          <small>${show.symbol} · tap to expand</small>
        </button>
      )}
      <div className={`cutscene ${show.error ? "failed" : show.step}`} hidden={hidden} role="dialog" aria-modal="true" aria-label="Coin launch">
        <canvas key={show.id} ref={canvas} aria-hidden="true" />
        <div className="cs-bars" aria-hidden="true" />
        <header>
          <span className={`cs-badge ${show.preview ? "preview" : ""}`}>{show.preview ? "PREVIEW · NOTHING IS SENT" : "LIVE · BASE MAINNET"}</span>
          <button onClick={over ? close : () => setHidden(true)}>{over ? "Close ✕" : "Hide ⤡"}</button>
        </header>
        <ol>
          {STAGES.map((s, i) => (
            <li key={s} className={show.step === "done" || i < at ? "done" : i === at ? (show.error ? "fail" : "now") : ""}>{s}</li>
          ))}
        </ol>
        <footer>
          <div key={title} className="cs-title" aria-live="polite">
            <small>${show.symbol} × {show.pair}{Number(show.devBuy) > 0 ? ` · dev buy ${show.devBuy}` : ""}</small>
            <h2>{show.preview && show.step === "done" ? "PREVIEW COMPLETE" : title}</h2>
            <p>{show.preview && show.step === "done" ? "This is how a real launch looks. No coin was created." : line}</p>
          </div>
          {show.coin && (
            <div className="cs-result">
              <code>{show.coin}</code>
              <div className="links">
                <button onClick={() => void navigator.clipboard.writeText(show.coin!)}>Copy address</button>
                <a href={`https://zora.co/coin/base:${show.coin}`} target="_blank" rel="noreferrer">Open on Zora ↗</a>
                <a href={`https://dexscreener.com/base/${show.coin}`} target="_blank" rel="noreferrer">Chart ↗</a>
              </div>
            </div>
          )}
          {show.tx && <a className="cs-tx" href={`https://basescan.org/tx/${show.tx}`} target="_blank" rel="noreferrer">View transaction ↗</a>}
          {over && <button className="btn btn-primary" onClick={close}>{show.error ? "Back to the portal" : "Done"}</button>}
        </footer>
      </div>
    </>
  );
}
