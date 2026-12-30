import type { CutType } from "./events";

let ctx: AudioContext | null = null;
const NOTES: Partial<Record<CutType, number[]>> = {
  load: [330, 440, 550], approve: [500, 500], buy: [392, 523, 659], sell: [659, 523, 392],
  cycle: [523, 659, 784, 1046], done: [523, 659, 784, 1046, 1318], stopped: [440, 294], error: [180, 140, 180, 140],
};

export function playSound(type: CutType) {
  const notes = NOTES[type];
  if (!notes) return;
  ctx ??= new AudioContext();
  void ctx.resume();
  notes.forEach((f, i) => {
    const o = ctx!.createOscillator();
    const g = ctx!.createGain();
    const at = ctx!.currentTime + i * 0.1;
    o.type = type === "error" ? "sawtooth" : "square";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.04, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.28);
    o.connect(g).connect(ctx!.destination);
    o.start(at);
    o.stop(at + 0.3);
  });
}
