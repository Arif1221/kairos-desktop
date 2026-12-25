import "./lib/unseen"; // first: it stands between the app and its frames
import "./lib/seen"; // before anything is saved
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "@fontsource-variable/urbanist";
import "./styles.css";
import "./pets.css";
import "./nowplaying.css";
import "./looks.css";
import "./marquee.css";
import "./sidebar.css";
import "./states.css";
import "./depth.css";
import "./zen.css";
import "./light.css"; // last: it goes over the looks
import "./player/engine"; // starts the audio engine
import "./player/sound"; // equaliser, built when turned on
import "./player/mood"; // rain and other sounds beside the song
import "./widget/host"; // desktop widget and taskbar buttons

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// The opening ends once the first page is drawn, but not before its logo has settled.
const splash = document.getElementById("splash");
if (splash) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const drawn = new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
  void drawn.then(() => {
    const wait = still ? 0 : Math.max(0, 900 - performance.now());
    setTimeout(() => {
      const root = document.documentElement;
      root.classList.add("intro"); // the parts of the window come in (styles.css)
      splash.classList.add("gone");
      setTimeout(() => splash.remove(), still ? 0 : 420);
      setTimeout(() => root.classList.remove("intro"), 1000);
    }, wait);
  });
}
