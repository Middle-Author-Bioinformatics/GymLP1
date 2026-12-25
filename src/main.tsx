import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import { StoreProvider } from "./lib/store";
import Workspace from "./coach/Workspace";
import "./index.css";

const demo = new URLSearchParams(window.location.search).get("demo") === "1";
createRoot(document.getElementById("root")!).render(
  demo ? (
    <HashRouter>
      <StoreProvider>
        <App />
      </StoreProvider>
    </HashRouter>
  ) : (
    <Workspace />
  ),
);
