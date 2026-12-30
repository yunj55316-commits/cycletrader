import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BRAND, MARK } from "./brand";
import { CHAPTERS, IntroScene } from "../scene/IntroScene";
import { HOW } from "./content";
import { BOT_URL } from "./telegram";
import TelegramIcon from "./TelegramIcon";

const SEEN = "cj_intro_v3";
const SECONDS = [6, 7, 9, 8];

const SLIDES: { shout: string; kicker: string; title: string; body: ReactNode }[] = [
  { shout: "WAKE UP", kicker: "This is Crypto Junkie", title: "Your coin. Your wallet. Your call.", body: <p>A launchpad for people who live on-chain. Name a coin, give it a face and put it on a real market, without handing anyone your keys.</p> },
  { shout: "4 CHAINS", kicker: "Stop tab-hopping", title: "One form. SOL, BNB, ETH, Base.", body: <p>Fill in your coin once and pick where it lives. The protocol behind each network is named on screen before you sign.</p> },
  { shout: "4 MOVES", kicker: "That is the whole thing", title: "Idea to market", body: <ol>{HOW.map(([t, d]) => <li key={t}><b>{t}.</b> {d}</li>)}</ol> },
  { shout: "YOU SIGN", kicker: "No blind clicks", title: "Rehearsed, then approved", body: <p>Every launch is simulated first. Connect a wallet and you approve each transaction yourself, or use a burner key that stays in this tab and signs for you.</p> },
  { shout: "REAL MONEY", kicker: "Straight talk", title: "No promises. No safety net.", body: <p>Most new coins go to zero and on-chain transactions cannot be undone. A simulation is not a profit guarantee. Only risk what you can lose.</p> },
];

export default function Intro() {
  const [open, setOpen] = useState(() => !sessionStorage.getItem(SEEN));
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<IntroScene | null>(null);
  const next = useRef<HTMLButtonElement>(null);
  const last = at === CHAPTERS - 1;

  const close = useCallback(() => {
    sessionStorage.setItem(SEEN, "1");
    setOpen(false);
  }, []);

  useEffect(() => {
    const replay = () => {
      setAt(0);
      setOpen(true);
    };
    addEventListener("cj-intro", replay);
    return () => removeEventListener("cj-intro", replay);
  }, []);

  useEffect(() => {
    dispatchEvent(new CustomEvent("ct-pause", { detail: open }));
    if (!open) return;
    document.body.style.overflow = "hidden";
    // keep keyboard focus off the page behind the cutscene
    const behind = document.querySelectorAll<HTMLElement>(".shell, .fx-switch");
    behind.forEach((el) => (el.inert = true));
    try {
      scene.current = new IntroScene(canvas.current!, MARK);
    } catch (e) {
      console.warn("WebGL unavailable", e);
    }
    next.current?.focus();
    return () => {
      document.body.style.overflow = "";
      behind.forEach((el) => (el.inert = false));
      scene.current?.dispose();
      scene.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (scene.current) scene.current.chapter = at;
  }, [at, open]);

  useEffect(() => {
    if (!open || paused || last) return;
    const timer = setTimeout(() => setAt(at + 1), SECONDS[at] * 1000);
    return () => clearTimeout(timer);
  }, [open, paused, at, last]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") setAt((v) => Math.min(v + 1, CHAPTERS - 1));
      if (e.key === "ArrowLeft") setAt((v) => Math.max(v - 1, 0));
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [open, close]);

  if (!open) return null;
  const slide = SLIDES[at];

  return (
    <div className="intro" role="dialog" aria-modal="true" aria-label="How Crypto Junkie works">
      <header>
        <img src={MARK} alt="" />
        <b>Crypto Junkie</b>
        {!last && <button onClick={() => setPaused(!paused)}>{paused ? "▶ Play" : "❚❚ Pause"}</button>}
        <button onClick={close}>Skip ✕</button>
      </header>
      <i className="intro-flash" key={`flash-${at}`} aria-hidden="true" />
      {at > 0 && !last && <b className="intro-shout" key={`shout-${at}`} aria-hidden="true">{slide.shout}</b>}
      <div className="intro-stage"><canvas ref={canvas} aria-hidden="true" />
        {at > 0 && !last && <img className="intro-badge" src={BRAND} alt="Crypto Junkie" />}
        {(at === 0 || last) && (
          <div className="brand-reveal" key={at}>
            <img src={BRAND} alt="Crypto Junkie" />
          </div>
        )}
      </div>
      <div className="intro-copy" key={at} aria-live="polite">
        <small>{slide.kicker}</small>
        <h2>{slide.title}</h2>
        {slide.body}
        {last && <a className="tg-btn intro-tg" href={BOT_URL} target="_blank" rel="noopener noreferrer"><TelegramIcon />Join the Telegram bot</a>}
      </div>
      <footer>
        <button disabled={!at} onClick={() => setAt(at - 1)}>← Back</button>
        <div className="intro-dots">
          {SLIDES.map((s, i) => (
            <button key={s.title} aria-label={s.title} aria-current={i === at} onClick={() => setAt(i)}>
              <i className={i < at ? "full" : i === at ? (paused || last ? "full" : "run") : ""} style={{ animationDuration: `${SECONDS[i] ?? 1}s` }} />
            </button>
          ))}
        </div>
        <button ref={next} className="go" onClick={() => (last ? close() : setAt(at + 1))}>{last ? "Enter 🚀" : "Next →"}</button>
      </footer>
    </div>
  );
}
