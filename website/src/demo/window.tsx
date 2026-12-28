import { createRoot } from "react-dom/client";
import { App } from "../../../src/App";
import "./demo.css";
import { settleInFrame } from "./frame";

settleInFrame();
createRoot(document.getElementById("root")!).render(<App />);
