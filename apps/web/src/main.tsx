import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary, watchPreloadErrors } from "./components/ErrorBoundary";
import { wipeUnfinishedOnce } from "./game/unfinished";
import { applyTokens } from "./theme/tokens";
import { startUsage } from "./usage/start";
import "./theme/global.css";

applyTokens();
watchPreloadErrors();
wipeUnfinishedOnce();
startUsage();

const root = document.getElementById("root");
if (!root) throw new Error("#root bulunamadı");

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
