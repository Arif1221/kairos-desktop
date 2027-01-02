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
import "./light.css"; // it goes over the looks
import "./home.css";
import "./records.css";
import "./studio.css";
import "./aside.css";
import "./player/engine"; // starts the audio engine
import "./player/sound"; // equaliser, built when turned on
import "./player/mood"; // rain and other sounds beside the song
import { endOpening } from "./lib/opening";
import "./widget/host"; // desktop widget and taskbar buttons
import "./ui/dailyCount"; // how many people use Kairos, if you allow it

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

endOpening();
