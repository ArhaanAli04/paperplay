import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { start } from "./login/session.ts";
import "./look/look.css";
import { feelPresses } from "./look/press.ts";
import "./pages.css";

// Only the built app has it. Without it, everything works, but not without the internet
if (import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no element with the id root");

feelPresses();
void start();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
