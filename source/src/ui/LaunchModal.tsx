import { useEffect, useState } from "react";

type Launch = { pair: string; amount: string; cycles: number; slip: string; per: string; total: string; confirm: () => void };

export default function LaunchModal() {
  const [d, setD] = useState<Launch | null>(null);

  useEffect(() => {
    const open = (e: Event) => setD((e as CustomEvent<Launch>).detail);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setD(null);
    addEventListener("ct-confirm", open);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("ct-confirm", open);
      removeEventListener("keydown", key);
    };
  }, []);

  if (!d) return null;
  const rows: [string, string][] = [["Pair", d.pair], ["Per cycle", d.amount], ["Cycles", String(d.cycles)], ["Slippage", d.slip], ["Est. net / cycle", d.per], ["Est. total cost", d.total]];

  return (
    <div className="modal-back" onClick={() => setD(null)}>
      <div className="modal hud" role="dialog" aria-modal="true" aria-labelledby="launchTitle" onClick={(e) => e.stopPropagation()}>
        <div className="cube3d" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} />)}</div>
        <h2 id="launchTitle">Review before launch</h2>
        <div className="modal-grid">
          {rows.map(([k, v], i) => (
            <div key={k} className="tilt" style={{ animationDelay: `${0.08 + i * 0.06}s` }}>
              <label>{k}</label>
              <b>{v}</b>
            </div>
          ))}
        </div>
        <p>These are real, irreversible transactions on Base. Gas is extra. Buying and selling back to yourself to create volume is wash trading, which is illegal in many places.</p>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setD(null)} autoFocus>Cancel</button>
          <button className="btn btn-start" onClick={() => { setD(null); d.confirm(); }}>Confirm &amp; start</button>
        </div>
      </div>
    </div>
  );
}
