import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QuickAccess } from "./features/quick-access/QuickAccess";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QuickAccess />
  </StrictMode>,
);
