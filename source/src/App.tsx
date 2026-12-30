import { useEffect } from "react";
import { initEngine } from "./engine/cycle";
import Panels from "./ui/Panels";
import Stage from "./ui/Stage";

let started = false;

export default function App() {
  useEffect(() => {
    if (started) return;
    started = true;
    (document.getElementById("btnStart") as HTMLButtonElement).disabled = true;
    (document.getElementById("btnStop") as HTMLButtonElement).disabled = true;
    initEngine();
  }, []);

  return (
    <>
      <Stage />
      <Panels />
    </>
  );
}
