import type { Shot } from "../scene/SceneEngine";

let ctx: AudioContext | null = null;
const NOTES: Record<Shot, number[]> = {
  intro: [220, 330, 440, 660], load: [330, 440, 550], approve: [500, 500], buy: [392, 523, 659],
  sell: [659, 523, 392], cycle: [523, 659, 784, 1046], done: [523, 659, 784, 1046, 1318], stopped: [440, 294], error: [180, 140, 180, 140], launch: [196, 262, 330, 392, 523, 659, 784, 1046],
};

export function playSound(shot: Shot) {
  ctx ??= new AudioContext();
  void ctx.resume();
  NOTES[shot].forEach((f, i) => {
    const o = ctx!.createOscillator();
    const g = ctx!.createGain();
    const at = ctx!.currentTime + i * 0.12;
    o.type = shot === "error" ? "sawtooth" : "triangle";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.07, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.35);
    o.connect(g).connect(ctx!.destination);
    o.start(at);
    o.stop(at + 0.4);
  });
}
