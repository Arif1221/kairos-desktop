// The background, one click away: the picture button beside the window's buttons opens this.

import { lite, useSettings, type Values } from "../theme/settings";
import { pickOwnPics, removeOwnPic, useOwnPics } from "../library/ownPics";
import { backPic, named, Part, Pick, Segs, Slider, Switch } from "./controls";
import { IPlus, ITrash } from "./icons";
import { isPic, PIC_NAMES } from "./picArt";
import { SILK_NAMES } from "./silkArt";

type Kind = "song" | "cover" | "mine"; // each is also a setting; "song" stands for all the silks and pictures
const kindOf = (back: Values["back"]): Kind => (back === "cover" || back === "mine" ? back : "song");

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
  const album = useSettings((s) => s.albumBack);
  const accent = useSettings((s) => s.accent);
  const kind = kindOf(back);
  const shown = <Switch of="backOn" title="Show a background" note="Off: only the page's own colour" />;
  if (!useSettings((s) => s.backOn)) return shown;
  return (
    <>
      {shown}
      <Part title="Background">
        <Segs label="Kind of background" list={[["song", "Silk"], ["cover", "Cover"], ["mine", "Yours"]]} value={kind} set={(k: Kind) => set({ back: k })} />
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
          {kind === "mine" ? <OwnPics /> : <Segs label="Background" list={[["song", "By song"], ...named(SILK_NAMES), ...named(PIC_NAMES)]} value={back} set={(v) => set({ back: v })} pic={backPic} />}
          {kind === "song" && <Switch of="albumBack" title="Album colours" note="The background is dyed in the colours of the cover" />}
          {kind === "song" && !isPic(back) && !album && <label className="swatch-own"><input type="color" value={accent} onChange={(e) => set({ accent: e.target.value })} />Your own</label>}
          <div className="back-sliders">
            {!easy && <Slider of="backSpeed" title="Speed" min={0} max={300} unit="%" />}
            <Slider of="backBlur" title="Blur" min={0} max={30} unit=" px" />
            <Slider of="backDim" title="Fade" min={10} max={90} unit="%" />
          </div>
        </>
      )}
    </>
  );
}
