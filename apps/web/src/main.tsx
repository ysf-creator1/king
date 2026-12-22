import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary, watchPreloadErrors } from "./components/ErrorBoundary";
import { applyTokens } from "./theme/tokens";
import "./theme/global.css";

applyTokens();
watchPreloadErrors();

const root = document.getElementById("root");
if (!root) throw new Error("#root bulunamadı");

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
