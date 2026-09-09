import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App";
import { AuthProvider } from "./auth";
import { ToastProvider } from "./components/ui";
import { FaceVerificationProvider } from "./facial";
import { ThemeProvider } from "./theme/ThemeProvider";
import { AppStoreProvider } from "./hooks/useAppStore";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <AppStoreProvider>
          <ToastProvider>
            <ThemeProvider>
              <FaceVerificationProvider><App /></FaceVerificationProvider>
            </ThemeProvider>
          </ToastProvider>
        </AppStoreProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
