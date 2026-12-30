import { useCallback, useEffect, useRef, useState } from "react";
import { SceneEngine, type Shot, type Theme } from "../scene/SceneEngine";
import { buildCut, type Cut, type CutData } from "./scripts";
import { playSound } from "./sound";
import Theater from "./Theater";
import { isOver, reduceRun, RUN_EVENTS, type Run } from "./runState";

type Prefs = { theme: Theme; cuts: boolean; sound: boolean; high: boolean; rain: boolean };
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function loadPrefs(): Prefs {
  const base: Prefs = { theme: "cyber", cuts: !reduced(), sound: false, high: innerWidth > 800, rain: false };
  try {
    const saved = localStorage.getItem("ct_view2");
    if (saved) return { ...base, ...JSON.parse(saved) };
    // older saves keep their options but move to the new look
    return { ...base, ...JSON.parse(localStorage.getItem("ct_view") || "{}"), theme: "cyber" };
  } catch {
    return base;
  }
}

function Typed({ text }: { text: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((v) => Math.min(v + 2, text.length)), 30);
    return () => clearInterval(id);
  }, [text]);
  return <p aria-label={text}>{text.slice(0, n)}<span className="caret">▌</span></p>;
}

export default function Stage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<SceneEngine | null>(null);
  const [prefs, setPrefs] = useState(loadPrefs);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const [cut, setCut] = useState<(Cut & { id: number; preview: boolean }) | null>(null);
  const [open, setOpen] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [minimized, setMinimized] = useState(false);
  const theater = !!run && prefs.cuts && !minimized;

  const chain = useRef({ done: 0, total: 0 });

  const show = useCallback((data: CutData, force = false) => {
    if (data.type === "pulse") engine.current?.pulse();
    const fx = engine.current?.extras;
    if (fx && !force) {
      if (data.type === "load") {
        fx.setData("pair", `${data.sym} / ${data.quote}`);
        fx.setData("price", data.price ?? "—");
        fx.setData("liq", data.liquidity ?? "—");
      }
      const c0 = chain.current;
      if (data.cycles) c0.total = data.cycles;
      if (data.type === "buy") c0.done = (data.n ?? 1) - 1;
      if (data.type === "cycle") c0.done = data.n ?? c0.done;
      if (["buy", "sell", "cycle", "done", "stopped", "error"].includes(data.type))
        fx.setChain(c0.done, c0.total, !["done", "stopped", "error"].includes(data.type));
    }
    // real and simulated runs are shown by the persistent theater, not by timed scenes
    if (!force && RUN_EVENTS.includes(data.type)) {
      if (data.type === "start") {
        setMinimized(false);
        engine.current?.setLogo(null);
      }
      setCut(null);
      setRun((prev) => reduceRun(prev, data));
      if (data.sym && !data.sim) engine.current?.setSymbol(data.sym);
      if (prefsRef.current.sound && data.type !== "start" && data.type !== "pulse") playSound(data.type as Shot);
      return;
    }
    const c = buildCut(data);
    if (!force && !data.sim && data.sym && data.sym !== "TOKEN") engine.current?.setSymbol(data.sym);
    if (prefsRef.current.sound) playSound(c.shot);
    if (!force && !prefsRef.current.cuts) return engine.current?.pulse();
    engine.current?.play(c.shot, c.dur);
    setCut({ ...c, id: performance.now(), preview: force || !!data.sim });
  }, []);

  const end = useCallback(() => {
    engine.current?.endShot();
    setCut(null);
  }, []);

  useEffect(() => {
    try {
      engine.current = new SceneEngine(canvas.current!);
    } catch (e) {
      console.warn("WebGL unavailable", e);
    }
    const onCut = (e: Event) => show((e as CustomEvent<CutData>).detail);
    const onPage = (e: Event) => {
      if (engine.current) engine.current.page = (e as CustomEvent<string>).detail;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      end();
      setMinimized(true);
    };
    const onLogo = (e: Event) => engine.current?.setLogo((e as CustomEvent<string>).detail);
    const onPreview = () => show({ type: "launch", sym: "DEMO", quote: "QUOTE", message: "preview only", amount: "0" }, true);
    addEventListener("ct-logo", onLogo);
    addEventListener("ct-preview", onPreview);
    addEventListener("ct-cut", onCut);
    addEventListener("ct-page", onPage);
    addEventListener("keydown", onKey);
    show({ type: "intro" });
    return () => {
      removeEventListener("ct-logo", onLogo);
      removeEventListener("ct-preview", onPreview);
      removeEventListener("ct-cut", onCut);
      removeEventListener("ct-page", onPage);
      removeEventListener("keydown", onKey);
      engine.current?.dispose();
      engine.current = null;
    };
  }, [show, end]);

  useEffect(() => {
    engine.current?.setTheme(prefs.theme);
    engine.current?.setQuality(prefs.high);
    engine.current?.setRain(prefs.rain);
    document.documentElement.dataset.theme = prefs.theme;
    localStorage.setItem("ct_view2", JSON.stringify(prefs));
  }, [prefs]);

  // the 3D scene follows the run for as long as the theater is up
  useEffect(() => {
    engine.current?.setRun(theater ? run!.phase : null);
  }, [theater, run?.phase]);

  // finished runs close themselves; faults stay until dismissed
  useEffect(() => {
    if (!run || !isOver(run.phase) || run.phase === "error") return;
    const id = setTimeout(() => setRun(null), 12000);
    return () => clearTimeout(id);
  }, [run?.phase]);

  useEffect(() => {
    document.body.classList.toggle("cinema", !!cut || theater);
  }, [cut, theater]);

  useEffect(() => {
    if (!cut) return;
    const id = setTimeout(end, cut.dur * 1000);
    return () => clearTimeout(id);
  }, [cut, end]);

  const set = (p: Partial<Prefs>) => setPrefs((v) => ({ ...v, ...p }));
  const stopRun = () => {
    document.getElementById("btnStop")!.click();
    setRun((r) => r && { ...r, stopping: true });
  };
  const previews: Shot[] = ["intro", "load", "buy", "sell", "cycle", "done", "launch", "error"];

  return (
    <>
      <canvas ref={canvas} id="stage" aria-hidden="true" />
      <div className="vignette" />

      <div className="director">
        {open && (
          <div className="director-panel hud">
            <h4>Environment</h4>
            <div className="seg">
              {(["cyber", "nebula", "sunset", "matrix"] as Theme[]).map((t) => (
                <button key={t} className={prefs.theme === t ? "on" : ""} onClick={() => set({ theme: t })}>{t}</button>
              ))}
            </div>
            <h4>Options</h4>
            <div className="seg">
              <button className={prefs.cuts ? "on" : ""} onClick={() => set({ cuts: !prefs.cuts })}>Cutscenes</button>
              <button className={prefs.sound ? "on" : ""} onClick={() => set({ sound: !prefs.sound })}>Sound</button>
              <button className={prefs.high ? "on" : ""} onClick={() => set({ high: !prefs.high })}>Bloom HD</button>
              <button className={prefs.rain ? "on" : ""} onClick={() => set({ rain: !prefs.rain })}>Rain</button>
            </div>
            <h4>Preview scenes (visual only, no trades)</h4>
            <div className="seg wrap">
              {previews.map((type) => (
                <button key={type} onClick={() => { setOpen(false); show({ type, sym: "DEMO", quote: "QUOTE", n: 1, cycles: 4, amount: "0", limit: "0", price: "preview", liquidity: "preview", routerOk: true, message: "Preview of the fault scene. Nothing is wrong." }, true); }}>{type}</button>
              ))}
            </div>
            <p className="hint">Drag the background to orbit · scroll to zoom</p>
          </div>
        )}
        <button className="director-toggle hud" onClick={() => setOpen(!open)} aria-expanded={open}>🎬 Director</button>
      </div>

      {run && prefs.cuts && (
        <Theater run={run} minimized={minimized} onMinimize={setMinimized} onStop={stopRun} onClose={() => setRun(null)} />
      )}

      {cut && (
        <div className={`cinematic ${cut.shot}`} key={cut.id} role="status">
          <div className="letter top">
            <span className="rec">● {cut.preview ? "PREVIEW · NO TRADES" : "LIVE SCENE"}</span>
            <span>{cut.chapter}</span>
            <div>
              <button onClick={end}>Skip ▸▸ <kbd>Esc</kbd></button>
            </div>
          </div>
          <div className="titlecard">
            <small>{cut.chapter}</small>
            <h2>{cut.title}</h2>
          </div>
          <div className="boxes">
            {cut.boxes.map(([k, v], i) => (
              <div className="cube-wrap" style={{ animationDelay: `${0.4 + i * 0.18}s` }} key={k}>
                <div className="cbox hud tilt">
                  <label>{k}</label>
                  <b>{v}</b>
                </div>
              </div>
            ))}
          </div>
          <div className="dialog hud">
            <div className="avatar">AI</div>
            <div><strong>ARIA · engine narrator</strong><Typed text={cut.line} /></div>
          </div>
          <div className="letter bottom"><i style={{ animationDuration: `${cut.dur}s` }} /></div>
        </div>
      )}
    </>
  );
}
