import "./polyfill";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./portal.css";
import "./junkie.css";
import "./wallet/kit.css";
import "./telegram.css";
import "./upgrade.css";
import App from "./App";
import { loadBrand } from "./ui/brand";

void loadBrand().finally(() => createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
));
