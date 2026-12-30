import type { CutData } from "./scripts";

export type Phase = "arming" | "approve" | "buy" | "confirm" | "sell" | "sealed" | "done" | "stopped" | "error";

export type Run = {
  phase: Phase;
  sim: boolean;
  cycles: number;
  n: number;
  done: number;
  sym: string;
  quote: string;
  amount: string;
  limit: string;
  tx: string;
  message: string;
  startedAt: number;
  endedAt: number;
  feed: { id: number; text: string }[];
  stopping: boolean;
};

export const RUN_EVENTS = ["start", "approve", "buy", "pulse", "sell", "cycle", "done", "stopped", "error"];
export const isOver = (p: Phase) => p === "done" || p === "stopped" || p === "error";

let feedId = 0;

/** Folds one engine event into the state of the current run. Display only. */
export function reduceRun(prev: Run | null, d: CutData): Run | null {
  if (d.type === "start" || !prev || isOver(prev.phase)) {
    // an end event without a live run has nothing to show
    if (d.type === "pulse" || d.type === "done" || d.type === "stopped") return prev;
    prev = {
      phase: "arming", sim: !!d.sim, cycles: d.cycles ?? 1, n: 1, done: 0, sym: d.sym ?? "TOKEN", quote: d.quote ?? "QUOTE",
      amount: d.amount ?? "—", limit: "—", tx: "", message: "", startedAt: Date.now(), endedAt: 0, feed: [], stopping: false,
    };
  }
  const run: Run = { ...prev, cycles: d.cycles ?? prev.cycles, n: d.n ?? prev.n };
  const note = (text: string) => (run.feed = [{ id: ++feedId, text }, ...run.feed].slice(0, 4));

  switch (d.type) {
    case "start": note(`Run armed · ${run.cycles} cycle(s)`); break;
    case "approve": run.phase = "approve"; note("Token approval sent"); break;
    case "buy":
    case "sell":
      run.phase = d.type;
      run.amount = d.amount ?? run.amount;
      run.limit = d.limit ?? "—";
      run.tx = d.tx ?? "";
      note(`#${run.n} ${d.type} sent`);
      break;
    case "pulse": run.phase = "confirm"; note(`#${run.n} buy confirmed`); break;
    case "cycle": run.phase = "sealed"; run.done = run.n; note(`#${run.n} cycle sealed`); break;
    case "done":
    case "stopped":
      run.phase = d.type;
      run.endedAt = Date.now();
      break;
    case "error":
      run.phase = "error";
      run.message = d.message ?? "Unknown error";
      run.endedAt = Date.now();
      break;
  }
  return run;
}
