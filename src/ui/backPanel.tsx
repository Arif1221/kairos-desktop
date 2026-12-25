// The background, one click away: the picture button beside the window's buttons opens this.

import { useSettings, type Values } from "../theme/settings";
import { backPic, named, Part, Pick, Segs, Slider } from "./controls";
import { DRAWN_NAMES } from "./crayonArt";
import { LIVE_NAMES } from "./liveArt";
import { PIXEL_NAMES } from "./pixelArt";

type Kind = "cover" | "live" | "pixels" | "auto"; // each is also the setting that goes by song
const LISTS = { live: LIVE_NAMES, pixels: PIXEL_NAMES, auto: DRAWN_NAMES } as const;
const kindOf = (back: Values["back"]): Kind => (Object.keys(LISTS) as (keyof typeof LISTS)[]).find((k) => k === back || back in LISTS[k]) ?? "cover";

export function BackPanel() {
  const back = useSettings((s) => s.back);
  const black = useSettings((s) => s.theme === "black");
  const set = useSettings((s) => s.set);
  const kind = kindOf(back);
  return (
    <>
      <Part title="Background">
        <Segs label="Kind of background" list={[["cover", "Cover"], ["live", "Live"], ["pixels", "Pixel art"], ["auto", "Crayon"]]} value={kind} set={(k: Kind) => set({ back: k })} />
      </Part>
      {black && <p className="fine">The Pure black theme keeps this black. Pick another theme to see it.</p>}
      {kind === "cover" ? (
        <Part title="Blurred cover"><Pick of="blur" label="How much of the cover shows" list={[["off", "Off"], ["soft", "Some"], ["strong", "More"]]} /></Part>
      ) : (
        <>
          <Segs label="Background" list={[[kind, "By song"], ...named(LISTS[kind] as Record<Values["back"], string>)]} value={back} set={(v) => set({ back: v })} pic={backPic} />
          <div className="back-sliders">
            <Slider of="backSpeed" title="Speed" min={0} max={300} unit="%" />
            <Slider of="backBlur" title="Blur" min={0} max={30} unit=" px" />
            <Slider of="backDim" title="Fade" min={20} max={90} unit="%" />
          </div>
        </>
      )}
    </>
  );
}
