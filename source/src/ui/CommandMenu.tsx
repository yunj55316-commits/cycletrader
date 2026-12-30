import { useEffect, useState } from "react";

const go = (page: string) => (document.querySelector(`.nav-link[data-page="${page}"]`) as HTMLElement | null)?.click();
const COMMANDS: [string, string, () => void][] = [
  ["🏠", "Dashboard", () => go("dash")],
  ["🪙", "Create a coin", () => go("create")],
  ["⚙", "Cycle engine", () => go("engine")],
  ["🛰", "Launch board", () => go("launches")],
  ["▤", "Analytics", () => go("analytics")],
  ["🛡", "Tools: approvals and inspector", () => go("tools")],
  ["📖", "Docs", () => go("docs")],
  ["🔑", "Wallet & pool", () => (document.getElementById("walletChip") as HTMLElement).click()],
  ["🚀", "Preview launch cutscene (no transaction)", () => window.dispatchEvent(new CustomEvent("ct-preview", { detail: "launch" }))],
];

/** Ctrl/Cmd + K jumps anywhere. */
export default function CommandMenu() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const list = COMMANDS.filter(([, label]) => label.toLowerCase().includes(q.toLowerCase()));

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQ("");
        setAt(0);
        setOpen((v) => !v);
      } else if (e.key === "Escape") setOpen(false);
    };
    const show = () => { setQ(""); setAt(0); setOpen(true); };
    addEventListener("keydown", key);
    addEventListener("ct-menu", show);
    return () => {
      removeEventListener("keydown", key);
      removeEventListener("ct-menu", show);
    };
  }, []);

  if (!open) return null;
  const run = (i: number) => {
    setOpen(false);
    list[i]?.[2]();
  };

  return (
    <div className="modal-back cmd-back" onClick={() => setOpen(false)}>
      <div className="modal hud cmd" role="dialog" aria-modal="true" aria-label="Command menu" onClick={(e) => e.stopPropagation()}>
        <input
          autoFocus
          value={q}
          placeholder="Jump to…"
          onChange={(e) => { setQ(e.target.value); setAt(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setAt((v) => Math.min(v + 1, list.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setAt((v) => Math.max(v - 1, 0)); }
            if (e.key === "Enter") run(at);
          }}
        />
        {list.map(([icon, label], i) => (
          <button key={label} className={i === at ? "on" : ""} onPointerEnter={() => setAt(i)} onClick={() => run(i)}>
            <span>{icon}</span>{label}
          </button>
        ))}
      </div>
    </div>
  );
}
