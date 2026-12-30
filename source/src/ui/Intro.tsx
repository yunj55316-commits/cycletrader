import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import logo from "../assets/logo.webp";
import { CHAPTERS, IntroScene } from "../scene/IntroScene";
import { HOW, WHY } from "./content";

const SEEN = "cj_intro_seen";
const SECONDS = [5, 6, 8, 7];

const SLIDES: { kicker: string; title: string; body: ReactNode }[] = [
  { kicker: "Welcome, degen", title: "Crypto Junkie", body: <p>Your own launchpad for SOL, BNB, ETH and Base. Here is how it works in half a minute.</p> },
  { kicker: "One brand, four chains", title: "Pick your poison", body: <p>Fill in your coin once, then choose Junkie SOL, Junkie BNB, Junkie ETH or Junkie Base. The protocol behind each one is named on screen before you sign.</p> },
  { kicker: "How the site works", title: "Four moves to launch", body: <ol>{HOW.map(([t, d]) => <li key={t}><b>{t}.</b> {d}</li>)}</ol> },
  { kicker: "Before your money moves", title: "Simulated first", body: <p>Every launch is rehearsed against the chain before it is sent. If it would revert, it stops there. A rehearsal is not a price or profit guarantee.</p> },
  { kicker: "Why Junkie", title: "Stop tab-hopping", body: <ul>{WHY.map(([icon, t]) => <li key={t}><span aria-hidden="true">{icon}</span> {t}</li>)}</ul> },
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
      scene.current = new IntroScene(canvas.current!, logo);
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
        <img src={logo} alt="" />
        <b>Crypto Junkie</b>
        {!last && <button onClick={() => setPaused(!paused)}>{paused ? "▶ Play" : "❚❚ Pause"}</button>}
        <button onClick={close}>Skip ✕</button>
      </header>
      <div className="intro-stage"><canvas ref={canvas} aria-hidden="true" /></div>
      <div className="intro-copy" key={at} aria-live="polite">
        <small>{slide.kicker}</small>
        <h2>{slide.title}</h2>
        {slide.body}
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
