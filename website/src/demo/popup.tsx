import { createRoot } from "react-dom/client";
import { QuickAccess } from "../../../src/features/quick-access/QuickAccess";
import "./demo.css";
import { settleInFrame } from "./frame";

settleInFrame();
createRoot(document.getElementById("root")!).render(<QuickAccess />);
