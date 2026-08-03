import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { ApiProvider, httpApi } from "./lib/api";
import { SessionProvider } from "./session";
import { ToastProvider } from "./ui";
import "./styles.css";

const base = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ApiProvider api={httpApi(base)}>
      <BrowserRouter>
        <SessionProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </SessionProvider>
      </BrowserRouter>
    </ApiProvider>
  </StrictMode>,
);
