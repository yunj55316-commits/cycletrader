import { useEffect } from "react";
import "./upgrade.css";
import "./theater.css";
import "./cyber.css";
import "./zora.css";
import CommandMenu from "./ui/CommandMenu";
import { initEngine } from "./engine/cycle";
import Panels from "./ui/Panels";
import Stage from "./ui/Stage";
import LaunchModal from "./ui/LaunchModal";
import SetupModal from "./ui/SetupModal";
import { initExtras } from "./ui/terminal";

let started = false;

export default function App() {
  useEffect(() => {
    if (started) return;
    started = true;
    (document.getElementById("btnStart") as HTMLButtonElement).disabled = true;
    (document.getElementById("btnStop") as HTMLButtonElement).disabled = true;
    initEngine();
    initExtras();
  }, []);

  return (
    <>
      <Stage />
      <Panels />
      <SetupModal />
      <LaunchModal />
      <CommandMenu />
    </>
  );
}
