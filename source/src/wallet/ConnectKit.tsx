import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import Logo from "../ui/Logo";
import { choices, closeKit, disconnect, openKit, pick, pickWalletConnect, projectId, snapshot, subscribe, type Family } from "./kit";

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
export const useKit = () => useSyncExternalStore(subscribe, snapshot);

/** Shows the connected browser wallet, with a way to disconnect or switch. */
export function ConnectedWallet({ family }: { family: Family }) {
  const account = useKit()[family];
  if (!account) return null;
  return (
    <div className="kit-signed">
      <span>{account.name} · <b>{short(account.address)}</b></span>
      <button type="button" onClick={() => void disconnect(family)}>Disconnect</button>
    </div>
  );
}

export default function ConnectKit() {
  const s = useKit();
  const [qr, setQr] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const family = s.open;

  useEffect(() => {
    setQr("");
    if (s.uri) void QRCode.toDataURL(s.uri, { width: 520, margin: 2, color: { dark: "#0b1718", light: "#f4ffe0" } }).then(setQr);
  }, [s.uri]);

  useEffect(() => {
    if (!family) return;
    const before = document.activeElement as HTMLElement | null;
    const behind = document.querySelectorAll<HTMLElement>(".shell");
    behind.forEach((el) => (el.inert = true));
    box.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && closeKit();
    addEventListener("keydown", key);
    return () => {
      behind.forEach((el) => (el.inert = false));
      removeEventListener("keydown", key);
      before?.focus();
    };
  }, [family]);

  if (!family) return null;
  const list = choices(family);
  const account = s[family];
  const tab = (f: Family, label: string) => (
    <button type="button" role="tab" aria-selected={family === f} onClick={() => openKit(f)}>{label}</button>
  );

  return createPortal(
    <div className="kit-veil" onClick={(e) => e.target === e.currentTarget && closeKit()}>
      <div className="kit" role="dialog" aria-modal="true" aria-label="Junkie Wallet" tabIndex={-1} ref={box}>
        <button type="button" className="kit-x" aria-label="Close" onClick={closeKit}>✕</button>
        <Logo full className="kit-logo" />
        <h2>Junkie Wallet</h2>
        <p className="kit-note">With a connected wallet, <b>you approve every transaction</b> yourself. We never see your key.</p>
        <div className="kit-tabs" role="tablist">{tab("evm", "Base · ETH · BNB")}{tab("sol", "Solana")}</div>

        {account && (
          <div className="kit-account">
            <span>{account.name}<b>{short(account.address)}</b></span>
            <button type="button" onClick={() => void disconnect(family)}>Disconnect</button>
          </div>
        )}

        <div className="kit-list">
          {list.map((w) => (
            <button type="button" key={w.id} onClick={() => void pick(family, w.id)}>
              {w.icon ? <img src={w.icon} alt="" /> : <i>👛</i>}{w.name}<small>detected</small>
            </button>
          ))}
          {family === "evm" && (
            <button type="button" onClick={() => void pickWalletConnect()}>
              <i>📱</i>Phone wallet<small>{projectId() ? "QR code" : "not set up"}</small>
            </button>
          )}
          {!list.length && <p className="kit-empty">No {family === "sol" ? "Solana" : "browser"} wallet found here. Install one, or open this site inside your wallet's browser.</p>}
        </div>

        {qr && (
          <div className="kit-qr">
            <img src={qr} alt="WalletConnect QR code" />
            <button type="button" onClick={() => void navigator.clipboard.writeText(s.uri)}>Copy link</button>
            <a href={s.uri}>Open wallet app</a>
          </div>
        )}
        {s.busy && <p className="kit-busy" role="status">{s.busy}</p>}
        {s.error && <p className="kit-error" role="alert">{s.error}</p>}
      </div>
    </div>,
    document.body,
  );
}
