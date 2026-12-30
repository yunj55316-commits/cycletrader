import { useEffect } from "react";
import { initEngine } from "./engine/cycle";
import Panels from "./ui/Panels";
import Stage from "./ui/Stage";
import LaunchModal from "./ui/LaunchModal";
import SetupModal from "./ui/SetupModal";
import { initExtras } from "./ui/terminal";
import ForgeCutscene from "./ui/ForgeCutscene";
import Intro from "./ui/Intro";
import ConnectKit from "./wallet/ConnectKit";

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
      <ForgeCutscene />
      <Intro />
      <ConnectKit />
    </>
  );
}
