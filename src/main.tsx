import React from "react";
import ReactDOM from "react-dom/client";
(window as any).EXCALIDRAW_ASSET_PATH = "/";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
