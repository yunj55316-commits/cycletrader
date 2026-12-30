import { useEffect, useState } from "react";
import idle from "../assets/idle.webp";
import hype from "../assets/hype.webp";
import rekt from "../assets/rekt.webp";
import type { CutData, CutType } from "./events";

type Mood = { face: string; tag: string; line: string };

const MOODS: Record<CutType | "boot", Mood> = {
  boot: { face: idle, tag: "BORED", line: "Load a pool or hit Simulate. I'm not getting up." },
  start: { face: idle, tag: "WAKING UP", line: "Fine. Let's cycle." },
  load: { face: idle, tag: "LOCKED IN", line: "Pool loaded. Read the numbers before you ape." },
  approve: { face: idle, tag: "SIGNING", line: "Approval sent. It's unlimited until you revoke it." },
  buy: { face: idle, tag: "BUYING", line: "Buy is out. Staring at the chain…" },
  pulse: { face: hype, tag: "FILLED", line: "Buy confirmed. Flipping it back." },
  sell: { face: idle, tag: "SELLING", line: "Sell is out. Don't refresh. Don't." },
  cycle: { face: hype, tag: "SEALED", line: "Another one in the tank." },
  done: { face: hype, tag: "KING", line: "All cycles done. Crown earned." },
  stopped: { face: idle, tag: "NAPPING", line: "Stopped. Waking me later?" },
  error: { face: rekt, tag: "REKT", line: "Something broke. Check the console and your balances." },
};

/** Live strip above the log: mascot mood, slime tank and one block per cycle. */
export default function JunkieHud() {
  const [s, setS] = useState({ type: "boot" as CutType | "boot", done: 0, cycles: 0, sim: false, hit: 0 });

  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<CutData>).detail;
      setS((p) => ({
        type: d.type,
        sim: d.type === "load" ? false : d.sim ?? p.sim,
        cycles: d.type === "load" ? 0 : d.cycles ?? p.cycles,
        done: d.type === "start" || d.type === "load" ? 0 : d.type === "cycle" ? d.n ?? p.done + 1 : p.done,
        hit: p.hit + 1,
      }));
    };
    addEventListener("ct-cut", on);
    return () => removeEventListener("ct-cut", on);
  }, []);

  const mood = MOODS[s.type];
  const fill = s.cycles ? s.done / s.cycles : 0;
  const blocks = Math.min(s.cycles, 48);
  const busy = ["start", "approve", "buy", "pulse", "sell", "cycle"].includes(s.type);

  return (
    <div className={`junkie ${s.type}${busy ? " busy" : ""}`}>
      <div className="face" key={s.hit}>
        <img src={mood.face} alt={`Mascot: ${mood.tag.toLowerCase()}`} />
      </div>
      <div className="say" role="status">
        <b>{mood.tag}{s.sim && <em>SIMULATION · nothing is sent</em>}</b>
        <p>{mood.line}</p>
        <div className="blocks" aria-hidden="true">
          {Array.from({ length: blocks }, (_, i) => (
            <i key={i} className={i < Math.floor(fill * blocks) ? "lit" : ""} />
          ))}
        </div>
      </div>
      <div className="tank" aria-label={`${s.done} of ${s.cycles} cycles sealed`}>
        <span style={{ height: `${fill * 100}%` }} />
        <strong>{s.done}/{s.cycles || "–"}</strong>
      </div>
      {(s.type === "cycle" || s.type === "done") && (
        <div className="splash" key={`s${s.hit}`} aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 41) % 100}%`, animationDelay: `${(i % 6) * 0.08}s` }} />
          ))}
        </div>
      )}
    </div>
  );
}
