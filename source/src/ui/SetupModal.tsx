import { useEffect, useRef, useState, type FormEvent } from "react";
import type { CutData } from "./scripts";

/**
 * Wallet & pool popup. It stays mounted while closed because the engine reads these inputs by id.
 */
export default function SetupModal() {
  const [open, setOpen] = useState(false);
  const [reveal, setReveal] = useState(false);
  const box = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let offered = false;
    const show = () => setOpen(true);
    const onClick = (e: MouseEvent) => (e.target as Element).closest?.("[data-setup]") && show();
    // offer the popup the first time the engine page is opened
    const onPage = (e: Event) => {
      if ((e as CustomEvent<string>).detail === "engine" && !offered) {
        offered = true;
        show();
      }
    };
    const onCut = (e: Event) => (e as CustomEvent<CutData>).detail.type === "load" && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("click", onClick);
    addEventListener("ct-page", onPage);
    addEventListener("ct-cut", onCut);
    addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      removeEventListener("ct-page", onPage);
      removeEventListener("ct-cut", onCut);
      removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setReveal(false);
      return;
    }
    const id = setTimeout(() => box.current?.querySelector<HTMLInputElement>("#inPk")?.focus(), 80);
    return () => clearTimeout(id);
  }, [open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    document.getElementById("btnLoad")!.click();
  };

  return (
    <div className={`modal-back setup ${open ? "" : "closed"}`} inert={!open} onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <form className="modal hud" role="dialog" aria-modal="true" aria-labelledby="setupTitle" ref={box} onSubmit={submit}>
        <div className="modal-head">
          <h2 id="setupTitle">Wallet &amp; Pool</h2>
          <button type="button" className="x" onClick={() => setOpen(false)} aria-label="Close">✕</button>
        </div>

        <label htmlFor="inPk">Private key <em>· burner only, never saved</em></label>
        <div className="with-btn">
          <input id="inPk" type={reveal ? "text" : "password"} placeholder="0x…" spellCheck={false} autoComplete="off" />
          <button type="button" onClick={() => setReveal(!reveal)} aria-pressed={reveal}>{reveal ? "Hide" : "Show"}</button>
        </div>

        <label htmlFor="inPool">Pool address</label>
        <input id="inPool" defaultValue="0x19e189ac128821cd335dff0488b70252cf22202a" spellCheck={false} />

        <div className="row2">
          <div>
            <label htmlFor="inQuote">Quote token <em>· pay with</em></label>
            <input id="inQuote" defaultValue="0x5038c67d7a7652a0451b03038260fa6d3dffc2eb" spellCheck={false} />
          </div>
          <div>
            <label htmlFor="inToken">Trade token <em>· buy/sell</em></label>
            <input id="inToken" defaultValue="0xbb8d01509c98f4719c0934c18009fa5bc26dbbb4" spellCheck={false} />
          </div>
        </div>

        <label htmlFor="inRpc">RPC endpoint</label>
        <input id="inRpc" defaultValue="https://mainnet.base.org" spellCheck={false} />

        <button type="submit" className="btn btn-primary" id="btnLoad">◈ Load pool &amp; verify router</button>
      </form>
    </div>
  );
}
