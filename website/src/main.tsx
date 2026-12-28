import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { Site } from "./site/Site";
import "./site/site.css";

createRoot(document.getElementById("root")!).render(
  <MotionConfig reducedMotion="user" transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
    <Site />
  </MotionConfig>,
);
