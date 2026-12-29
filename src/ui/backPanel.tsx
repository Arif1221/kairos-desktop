// The background, one click away: the picture button beside the window's buttons opens this.

import { lite, useSettings, type Values } from "../theme/settings";
import { pickOwnPics, removeOwnPic, useOwnPics } from "../library/ownPics";
import { backPic, named, Part, Pick, Segs, Slider } from "./controls";
import { IPlus, ITrash } from "./icons";
import { LIVE_NAMES } from "./liveArt";
import { STILL_NAMES } from "./stillArt";

type Kind = "song" | "cover" | "live" | "still" | "mine"; // each is also the setting that goes by song
const LISTS = { live: LIVE_NAMES, still: STILL_NAMES } as const;
const kindOf = (back: Values["back"]): Kind => (Object.keys(LISTS) as (keyof typeof LISTS)[]).find((k) => k === back || back in LISTS[k]) ?? (back === "mine" || back === "song" ? back : "cover");

/** Your own GIFs: pick one, add some, take one out. */
export function OwnPics() {
  const list = useOwnPics((o) => o.list);
  const mine = useSettings((s) => s.mine);
  const set = useSettings((s) => s.set);
  const now = list.length === 1 ? list[0] : list.find((p) => p.id === mine);
  const add = () => void pickOwnPics().then((p) => p && set({ back: "mine", mine: p.id }));
  if (!list.length)
    return (
      <button className="own-first" onClick={add}>
        <IPlus size={26} /><b>Add your own GIFs</b><span className="fine">Or a WebP, PNG or JPG. Kairos keeps a copy on this PC.</span>
      </button>
    );
  return (
    <>
      <Segs label="Your GIFs" list={[...(list.length > 1 ? [[0, "By song"] as const] : []), ...list.map((p) => [p.id, p.name, p.name] as const)]} value={now?.id ?? 0} set={(id) => set({ mine: id })} pic={(id) => (id ? <img src={list.find((p) => p.id === id)!.still} alt="" draggable={false} /> : backPic("mine"))} />
      <div className="own-tools">
        <button className="btn sm" onClick={add}><IPlus size={16} /> Add more</button>
        {now && <button className="btn sm ghost" onClick={() => void removeOwnPic(now)}><ITrash size={16} /> Remove this one</button>}
      </div>
    </>
  );
}

export function BackPanel() {
  const back = useSettings((s) => s.back);
  const black = useSettings((s) => s.theme === "black");
  const easy = useSettings(lite);
  const bare = useSettings((s) => s.blur === "off");
  const set = useSettings((s) => s.set);
  const kind = kindOf(back);
  return (
    <>
      <Part title="Background">
        <Segs label="Kind of background" list={[["song", "By song"], ["cover", "Cover"], ["live", "Live"], ["still", "Still"], ["mine", "Yours"]]} value={kind} set={(k: Kind) => set({ back: k })} />
      </Part>
      {!black && easy && <p className="fine">Performance mode is on, so it stays still.</p>}
      {black && <p className="fine">The Pure black theme keeps this black. Pick another theme to see it.</p>}
      {kind === "cover" ? (
        <>
          <Part title="Blurred cover"><Pick of="blur" label="How much of the cover shows" list={[["off", "Off"], ["soft", "Some"], ["strong", "More"]]} /></Part>
          {!bare && <Part title="Blur"><Pick of="blurDepth" label="How blurred it is" list={[["clear", "Light"], ["soft", "Medium"], ["dreamy", "Heavy"]]} /></Part>}
        </>
      ) : (
        <>
          {kind === "mine" ? <OwnPics /> : kind === "song" ? <p className="fine">Each song has its own, out of all of them.</p> : <Segs label="Background" list={[[kind, "By song"], ...named(LISTS[kind] as Record<Values["back"], string>)]} value={back} set={(v) => set({ back: v })} pic={backPic} />}
          <div className="back-sliders">
            {kind !== "still" && !easy && <Slider of="backSpeed" title="Speed" min={0} max={300} unit="%" />}
            <Slider of="backBlur" title="Blur" min={0} max={30} unit=" px" />
            <Slider of="backDim" title="Fade" min={10} max={90} unit="%" />
          </div>
        </>
      )}
    </>
  );
}
