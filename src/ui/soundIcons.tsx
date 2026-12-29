// A small drawing of each sound, for the mixer (sound.tsx).
import type { SoundId } from "../player/sounds";
import { make } from "./icons";

const CLOUD = "M7 14a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 7.200 3.500 3.500 0 0 1 17 14z";
const line = (...d: string[]) => make(d, false);

export const SOUND_ICONS: Record<SoundId, ReturnType<typeof make>> = {
  rain: line(CLOUD, "M8 17l-1.500 4M12.500 17L11 21M17 17l-1.500 4"),
  drizzle: line(CLOUD, "M8 18v.01M12 18v.01M16 18v.01M10 21.500v.01M14 21.500v.01"),
  window: line("M5 3h14v18H5z", "M12 3v18M5 12h14", "M8.500 6.500v2M15.500 6v1.500M8.500 15v1.500M15.500 15.500v2"),
  tent: line("M12 4L2.500 20h19z", "M12 11l-4.500 9M12 11l4.500 9"),
  forest: line("M9 3L4.500 10H7l-4 6.500h12L11 10h2.500z", "M9 16.500V21", "M19 4v3M21 11v3M18.500 17v3"),
  storm: line(CLOUD, "M13 12l-3 5h4l-2.500 5", "M6.500 18l-1 3M18.500 17l-1 3"),
  thunder: line("M13 2L5 14h6l-1 8 9-13h-6.500z"),
  waves: line("M2 8q2.500-3 5 0t5 0 5 0 5 0", "M2 13q2.500-3 5 0t5 0 5 0 5 0", "M2 18q2.500-3 5 0t5 0 5 0 5 0"),
  stream: line("M9 3q-7 5 1 9t-1 9", "M15 3q-7 5 1 9t-1 9"),
  boat: line("M3 16h18l-3 5H6z", "M12 16V3l6 9h-6M12 6l-5 6"),
  wind: line("M3 8h10a3 3 0 1 0-3-3", "M3 12h15a3 3 0 1 1-3 3", "M3 16h7a2.500 2.500 0 1 1-2.500 2.500"),
  pines: line("M8 3L4 10h2L2.500 17h11L10 10h2z", "M8 17v4", "M16 8h4M15.500 12H21M17 16h4"),
  birds: line("M2.500 9q3-4.500 5.500 0 2.500-4.500 5.500 0", "M11 17q2.700-4 5 0 2.300-4 5 0"),
  woods: line("M5 19C4 10 10 4 20 4c0 10-6 16-15 15z", "M5 19l9-9"),
  night: line("M19.500 14.500A8 8 0 1 1 10 4.500a6.500 6.500 0 0 0 9.500 10z", "M18 3v4M16 5h4"),
  fire: line("M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-3.500 2-4.500 0 2 1 3 2 3 1.500-2 0-6 2-9.500z"),
  train: line("M8 4h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z", "M5 11h14M9 14.500v.01M15 14.500v.01M8 18l-2 3M16 18l2 3"),
  plane: line("M12 3c1 0 1.500 1.500 1.500 3v3.500L21 14v2l-7.500-2v4l2.500 2v1.500L12 20.500 8 21.500V20l2.500-2v-4L3 16v-2l7.500-4.500V6c0-1.500.5-3 1.500-3z"),
  murmur: line("M5 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z", "M17 10h1.500a2.500 2.500 0 0 1 0 5H17M9 3v3M13 3v3"),
  vinyl: line("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z", "M6.500 12A5.500 5.500 0 0 1 12 6.500"),
  white: line("M3 9v6M7.500 5v14M12 9v6M16.500 4v16M21 8v8"),
  green: line("M3 11v2M7.500 8v8M12 4v16M16.500 8v8M21 11v2"),
  hum: line("M3 4v16M7.500 7v13M12 11v9M16.500 14.500V20M21 18v2"),
  piano: line("M4 4h16v16H4z", "M9.300 4v9M14.700 4v9M9.300 13v7M14.700 13v7"),
  guitar: line("M14 10l6-6M18.500 2.500l3 3", "M14 10a4 4 0 0 0-5 1 3 3 0 0 1-2 1 4.500 4.500 0 1 0 5 5 3 3 0 0 1 1-2 4 4 0 0 0 1-5z", "M9 15v.01"),
  pad: line("M2 12c3.300-10 6.700-10 10 0s6.700 10 10 0"),
  lofi: line("M4 15v-3a8 8 0 0 1 16 0v3", "M4 14h3.500v6H5a1 1 0 0 1-1-1zM20 14h-3.500v6H19a1 1 0 0 0 1-1z"),
};
