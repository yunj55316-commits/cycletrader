// Typed console commands. They only press the same buttons a user can press,
// so a real run still goes through the cost review popup.
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const COMMANDS = ["help", "gm", "status", "sim", "start", "stop", "setup", "copy", "export", "clear"];

function print(text: string, cls = "") {
  const d = document.createElement("div");
  d.className = "logline cmd " + cls;
  d.textContent = text;
  $("log").appendChild(d);
  $("log").scrollTop = 1e9;
}

function press(id: string, why: string) {
  const b = $<HTMLButtonElement>(id);
  if (b.disabled) print(why, "err");
  else b.click();
}

export function runCommand(raw: string) {
  const cmd = raw.trim().toLowerCase();
  if (!cmd) return;
  print(`junkie@base:~$ ${cmd}`, "you");
  switch (cmd) {
    case "help": print("commands: " + COMMANDS.join(" · ")); break;
    case "gm": print("gm, degen. drink water. check your slippage.", "ok"); break;
    case "status":
      print(`${$("stStatus").textContent} · cycles ${$("stDone").textContent} · net/cycle ${$("stNet").textContent} · gas ${$("stGas").textContent}`);
      break;
    case "sim": press("btnSim", "simulator is busy"); break;
    case "start": press("btnStart", "start is locked: run `setup` and load a pool first"); break;
    case "stop": press("btnStop", "nothing is running"); break;
    case "setup": document.querySelector<HTMLElement>("#page-engine [data-setup]")?.click(); break;
    case "copy": $("btnCopyLog").click(); break;
    case "export": $("btnExportLog").click(); break;
    case "clear": $("btnClearLog").click(); break;
    default: print(`unknown command "${cmd}". try help`, "err");
  }
}
