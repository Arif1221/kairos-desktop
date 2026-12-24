// Whether there is an internet connection, as Windows sees it, and whether Kairos may use it.

import { create } from "zustand";
import { useSettings } from "../theme/settings";

export const useNet = create<{ online: boolean }>(() => ({ online: typeof navigator === "undefined" || navigator.onLine !== false }));
if (typeof window !== "undefined") {
  window.addEventListener("online", () => useNet.setState({ online: true }));
  window.addEventListener("offline", () => useNet.setState({ online: false }));
}

/** No streaming now: there is no internet, or Offline mode is on. */
export const cutOff = () => useSettings.getState().offline || !useNet.getState().online;
export function useCutOff(): "offline" | "mode" | null {
  const mode = useSettings((s) => s.offline);
  const online = useNet((s) => s.online);
  return mode ? "mode" : online ? null : "offline";
}
