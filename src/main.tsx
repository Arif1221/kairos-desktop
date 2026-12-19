import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "@fontsource-variable/urbanist";
import "./styles.css";
import "./player/engine"; // starts the audio engine
import "./player/sound"; // equaliser, built when turned on

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
