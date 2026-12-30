import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { TelegramScene } from "../scene/TelegramScene";
import { MARK } from "./brand";
import { BOT_HANDLE, BOT_PITCH, BOT_URL } from "./telegram";
import TelegramIcon from "./TelegramIcon";

const PERKS: [icon: string, title: string, text: string][] = [
  ["🚀", "Launch coins", "Start your coin from the chat."],
  ["📈", "Trade", "Buy and sell without leaving Telegram."],
  ["👁", "Track", "Keep an eye on your coins and use the tools."],
];

/** Home page section that sends people to the Telegram bot. */
export default function TelegramPromo() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [qr, setQr] = useState("");
  const [flat, setFlat] = useState(false);

  useEffect(() => {
    void QRCode.toDataURL(BOT_URL, { width: 320, margin: 2, color: { dark: "#0b1718", light: "#f4ffe0" } }).then(setQr);
  }, []);

  useEffect(() => {
    let scene: TelegramScene;
    try {
      scene = new TelegramScene(canvas.current!, MARK);
    } catch (e) {
      console.warn("WebGL unavailable", e);
      setFlat(true);
      return;
    }
    let seen = false;
    let covered = false;
    const sync = () => (scene.active = seen && !covered);
    // only render while the section can be seen (also covers hidden pages)
    const watch = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      sync();
    });
    watch.observe(canvas.current!);
    const onPause = (e: Event) => {
      covered = (e as CustomEvent<boolean>).detail;
      sync();
    };
    const onMotion = (e: Event) => (scene.motion = (e as CustomEvent<boolean>).detail);
    scene.motion = document.documentElement.dataset.motion
      ? document.documentElement.dataset.motion === "on"
      : !matchMedia("(prefers-reduced-motion: reduce)").matches;
    addEventListener("ct-pause", onPause);
    addEventListener("cj-motion", onMotion);
    return () => {
      watch.disconnect();
      removeEventListener("ct-pause", onPause);
      removeEventListener("cj-motion", onMotion);
      scene.dispose();
    };
  }, []);

  return (
    <section className="tg" id="telegram" aria-labelledby="tg-title">
      <a className="tg-stage" href={BOT_URL} target="_blank" rel="noopener noreferrer" aria-label={`Open ${BOT_HANDLE} on Telegram`}>
        {flat ? <img src={MARK} alt="" /> : <canvas ref={canvas} aria-hidden="true" />}
        <span>Tap to open the bot</span>
      </a>
      <div className="tg-copy">
        <small><span className="pulse-dot" />Crypto Junkie on Telegram</small>
        <h2 id="tg-title">Launch coins &amp; tools <span className="grad">from your phone</span></h2>
        <p>{BOT_PITCH}</p>
        <ul>
          {PERKS.map(([icon, title, text]) => (
            <li key={title}><i aria-hidden="true">{icon}</i><div><b>{title}</b><span>{text}</span></div></li>
          ))}
        </ul>
        <div className="tg-join">
          <div>
            <a className="btn tg-btn" href={BOT_URL} target="_blank" rel="noopener noreferrer"><TelegramIcon />Join the bot</a>
            <a className="tg-link" href={BOT_URL} target="_blank" rel="noopener noreferrer">t.me/Crypto_Junkie_bot</a>
          </div>
          {qr && (
            <figure>
              <img src={qr} alt={`QR code for ${BOT_URL}`} />
              <figcaption>Scan with your phone</figcaption>
            </figure>
          )}
        </div>
      </div>
    </section>
  );
}
