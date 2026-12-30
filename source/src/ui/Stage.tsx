import { useEffect, useRef, useState } from "react";
import { JunkieScene } from "../scene/JunkieScene";
import { BRAND as logo } from "./brand";
import type { CutData } from "./events";
import { playSound } from "./sound";

/** 3D background plus the sound and motion switches. There are no overlays during a run. */
export default function Stage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<JunkieScene | null>(null);
  const [sound, setSound] = useState(() => localStorage.getItem("cj_sound") === "1");
  const [motion, setMotion] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  useEffect(() => {
    try {
      scene.current = new JunkieScene(canvas.current!, logo);
    } catch (e) {
      console.warn("WebGL unavailable", e);
    }
    const onCut = (e: Event) => {
      const { type } = (e as CustomEvent<CutData>).detail;
      scene.current?.react(type);
      if (soundRef.current) playSound(type);
    };
    const onPage = (e: Event) => {
      if (scene.current) scene.current.page = (e as CustomEvent<string>).detail;
    };
    const onPause = (e: Event) => {
      if (scene.current) scene.current.paused = (e as CustomEvent<boolean>).detail;
    };
    addEventListener("ct-pause", onPause);
    addEventListener("ct-cut", onCut);
    addEventListener("ct-page", onPage);
    return () => {
      removeEventListener("ct-pause", onPause);
      removeEventListener("ct-cut", onCut);
      removeEventListener("ct-page", onPage);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    scene.current?.setMotion(motion);
    document.documentElement.dataset.motion = motion ? "on" : "off";
    dispatchEvent(new CustomEvent("cj-motion", { detail: motion }));
  }, [motion]);
  useEffect(() => localStorage.setItem("cj_sound", sound ? "1" : "0"), [sound]);

  return (
    <>
      <canvas ref={canvas} id="stage" aria-hidden="true" />
      <div className="vignette" />
      <div className="fx-switch">
        <button className={sound ? "on" : ""} aria-pressed={sound} onClick={() => setSound(!sound)}>♪ Sound</button>
        <button className={motion ? "on" : ""} aria-pressed={motion} onClick={() => setMotion(!motion)}>✦ Motion</button>
      </div>
    </>
  );
}
