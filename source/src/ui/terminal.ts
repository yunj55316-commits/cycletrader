// Terminal helpers: phase tracker, log tools, CSV export, simulation and pointer effects.
// Nothing here signs or sends transactions.
import type { CutData } from "./events";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const ORDER = ["approve", "buy", "confirm", "sell", "sealed"];

let timer = 0;
let simulating = false;
let abortSim = false;
/** set when the wallet or market fields change, so a simulation cannot re-unlock Start */
let edited = false;

function setPhase(phase: string | null, text: string, failed = false) {
  const at = phase ? ORDER.indexOf(phase) : -1;
  $("pipeline").querySelectorAll<HTMLElement>("li").forEach((li, i) => {
    li.className = i < at || (phase === "sealed" && i === at) ? "done" : i === at ? "now" : "";
  });
  const label = $("phLabel");
  label.textContent = text;
  label.classList.toggle("failed", failed);
}

function startClock() {
  if (timer) return;
  const t0 = Date.now();
  $("elapsed").textContent = "00:00";
  timer = window.setInterval(() => {
    const s = Math.floor((Date.now() - t0) / 1000);
    $("elapsed").textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }, 500);
}

function stopClock() {
  clearInterval(timer);
  timer = 0;
}

function onCut(e: Event) {
  const d = (e as CustomEvent<CutData>).detail;
  const tag = `${d.sim ? "SIM · " : ""}cycle ${d.n ?? 1}/${d.cycles ?? 1}`;
  if (d.type === "approve") { startClock(); setPhase("approve", "Approving token for the router…"); }
  if (d.type === "buy") { startClock(); setPhase("buy", `${tag}: buy sent, waiting for the chain…`); }
  if (d.type === "pulse") setPhase("confirm", "Buy confirmed, preparing the sell…");
  if (d.type === "sell") setPhase("sell", `${tag}: sell sent, waiting for the chain…`);
  if (d.type === "cycle") setPhase("sealed", `${tag} complete`);
  if (d.type === "done") { stopClock(); setPhase("sealed", d.sim ? "Simulation finished. Nothing was sent." : "All cycles complete"); }
  if (d.type === "stopped") { stopClock(); setPhase(null, "Stopped"); }
  if (d.type === "error") { stopClock(); setPhase(null, d.message ?? "Error", true); }
}

function simLog(msg: string, cls = "") {
  const d = document.createElement("div");
  d.className = "logline sim " + cls;
  d.textContent = `${new Date().toLocaleTimeString()}  [SIM] ${msg}`;
  $("log").appendChild(d);
  $("log").scrollTop = 1e9;
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    const t0 = Date.now();
    const id = setInterval(() => {
      if (abortSim || Date.now() - t0 >= ms) {
        clearInterval(id);
        resolve();
      }
    }, 100);
  });

async function simulate() {
  const start = $<HTMLButtonElement>("btnStart");
  const stop = $<HTMLButtonElement>("btnStop");
  const sim = $<HTMLButtonElement>("btnSim");
  if (simulating || $("stStatus").textContent === "running") return;
  simulating = true;
  abortSim = false;
  edited = false;
  const startWas = start.disabled;
  const statusWas = $("stDone").textContent;
  start.disabled = sim.disabled = true;
  $<HTMLButtonElement>("btnLoad").disabled = true;
  stop.disabled = false;
  $("stStatus").textContent = "simulating";

  const cycles = Math.min(Math.max(parseInt($<HTMLInputElement>("inCycles").value) || 1, 1), 24);
  const amount = $<HTMLInputElement>("inAmount").value.trim() || "0";
  const emit = (type: CutData["type"], extra: Partial<CutData> = {}) =>
    window.dispatchEvent(new CustomEvent("ct-cut", { detail: { type, sim: true, sym: "DEMO", quote: "QUOTE", cycles, amount, limit: "simulated", ...extra } }));

  emit("start");
  simLog(`dry run of ${cycles} cycle(s). No wallet used, no transactions sent.`, "ok");
  for (let n = 1; n <= cycles && !abortSim; n++) {
    $("stDone").textContent = `${n - 1} / ${cycles}`;
    $("bar").style.width = ((n - 1) / cycles) * 100 + "%";
    simLog(`#${n} buy ${amount}`);
    emit("buy", { n });
    await sleep(4600);
    if (abortSim) break;
    emit("pulse", { n });
    await sleep(800);
    if (abortSim) break;
    simLog(`#${n} sell ${amount}`);
    emit("sell", { n });
    await sleep(4600);
    if (abortSim) break;
    emit("cycle", { n });
    simLog(`#${n} cycle sealed`, "ok");
    $("stDone").textContent = `${n} / ${cycles}`;
    $("bar").style.width = (n / cycles) * 100 + "%";
    await sleep(3600);
  }
  emit(abortSim ? "stopped" : "done");
  simLog(abortSim ? "stopped" : "finished", "ok");

  simulating = false;
  start.disabled = startWas || edited;
  sim.disabled = false;
  $<HTMLButtonElement>("btnLoad").disabled = false;
  stop.disabled = true;
  $("stStatus").textContent = "idle";
  $("stDone").textContent = statusWas;
  $("bar").style.width = "0%";
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const logText = () => Array.from($("log").children, (c) => c.textContent).join("\n");

function exportCsv() {
  const rows = JSON.parse(localStorage.getItem("ct_hist") || "[]") as Record<string, unknown>[];
  const keys = ["n", "time", "amount", "cost", "ret", "net", "buyTx", "sellTx"];
  const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  download("cycle-history.csv", [keys.join(","), ...rows.map((r) => keys.map((k) => cell(r[k])).join(","))].join("\n"), "text/csv");
}

function pointerEffects() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // 3D tilt toward the pointer
  let last: HTMLElement | null = null;
  const reset = () => {
    last?.style.removeProperty("--rx");
    last?.style.removeProperty("--ry");
  };
  document.addEventListener("pointermove", (e) => {
    const el = (e.target as Element).closest?.<HTMLElement>(".tilt, .kpi, .step") ?? null;
    if (el !== last) reset();
    last = el;
    if (!el || e.pointerType === "touch") return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 12}deg`);
    el.style.setProperty("--rx", `${-((e.clientY - r.top) / r.height - 0.5) * 12}deg`);
  });

  // button ripple
  document.addEventListener("pointerdown", (e) => {
    const b = (e.target as Element).closest?.<HTMLButtonElement>(".btn");
    if (!b || b.disabled) return;
    const r = b.getBoundingClientRect();
    const s = document.createElement("span");
    s.className = "ripple";
    s.style.left = `${e.clientX - r.left}px`;
    s.style.top = `${e.clientY - r.top}px`;
    b.appendChild(s);
    setTimeout(() => s.remove(), 600);
  });
}

export function initExtras() {
  window.addEventListener("ct-cut", onCut);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") document.querySelectorAll(".nav-menu").forEach((m) => m.classList.remove("open"));
    if (e.key === "Escape") document.querySelector<HTMLButtonElement>(".term-card.full .expand")?.click();
  });
  for (const id of ["inRpc", "inPk", "inQuote", "inToken", "inPool"]) $(id).addEventListener("input", () => (edited = true));
  // tapping anywhere else (or picking an item) closes the Cycle menu
  document.addEventListener("click", (e) => {
    const toggle = (e.target as Element).closest(".nav-menu > button");
    document.querySelectorAll(".nav-menu").forEach((m) => {
      const open = !!toggle && m.contains(toggle) && !m.classList.contains("open");
      m.classList.toggle("open", open);
      m.querySelector("button")!.setAttribute("aria-expanded", String(open));
    });
  });
  $("btnSim").addEventListener("click", () => void simulate());
  $("btnStop").addEventListener("click", () => {
    if (simulating) abortSim = true;
  });
  document.querySelectorAll<HTMLButtonElement>("[data-filter]").forEach((b) => {
    if (b.tagName !== "BUTTON") return;
    b.addEventListener("click", () => {
      $("log").dataset.filter = b.dataset.filter;
      document.querySelectorAll("button[data-filter]").forEach((x) => x.classList.toggle("on", x === b));
    });
  });
  $("btnCopyLog").addEventListener("click", async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    try {
      await navigator.clipboard.writeText(logText());
      b.textContent = "Copied ✓";
    } catch {
      b.textContent = "Blocked";
    }
    setTimeout(() => (b.textContent = "Copy"), 1500);
  });
  $("btnExportLog").addEventListener("click", () => download("cycle-log.txt", logText(), "text/plain"));
  $("btnClearLog").addEventListener("click", () => $("log").replaceChildren());
  $("btnCsv").addEventListener("click", exportCsv);
  $<HTMLButtonElement>("btnStop").disabled = true;
  pointerEffects();
}
