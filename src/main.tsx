import React from "react";
import ReactDOM from "react-dom/client";
import App from "./pages/App";
import { useThemeStore } from "./theme";
import "./styles.css";
import "./product.css";

// 尽早应用主题，避免首屏闪烁。
useThemeStore.getState().init();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
