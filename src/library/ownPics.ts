// Your own GIFs and pictures as backgrounds. Kairos keeps a copy on this PC, so the file you picked may go.

import { create } from "zustand";
import { useSettings } from "../theme/settings";
import { toast } from "../ui/toast";

export type OwnPic = { id: number; name: string; file: Blob; w: number; h: number; still: string }; // still: a small first frame, as a data: address
const MOST = 60e6; // bytes in one file
export const KINDS = ["image/gif", "image/webp", "image/png", "image/jpeg", "image/avif"];

export const useOwnPics = create<{ list: OwnPic[] }>(() => ({ list: [] }));

let db: Promise<IDBDatabase> | null = null;
const open = () =>
  (db ??= new Promise((done, fail) => {
    const r = indexedDB.open("kairos.pics", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("pics", { keyPath: "id" });
    r.onsuccess = () => done(r.result);
    r.onerror = () => ((db = null), fail(r.error));
  }));
const run = async <T,>(mode: IDBTransactionMode, ask: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const t = (await open()).transaction("pics", mode);
  return new Promise((done, fail) => {
    const r = ask(t.objectStore("pics"));
    t.oncomplete = () => done(r.result);
    t.onerror = t.onabort = () => fail(t.error);
  });
};

void run<OwnPic[]>("readonly", (s) => s.getAll()).then((list) => useOwnPics.setState({ list }), (e) => console.warn("[kairos] your pictures", e));

/** Its size and a small still. Fails on what the app can't play. */
async function look(file: Blob) {
  const pic = await createImageBitmap(file);
  const { width: w, height: h } = pic, c = document.createElement("canvas"), by = Math.max(240 / w, 135 / h);
  (c.width = 240), (c.height = 135);
  c.getContext("2d")!.drawImage(pic, (240 - w * by) / 2, (135 - h * by) / 2, w * by, h * by);
  pic.close();
  return { w, h, still: c.toDataURL("image/webp", 0.8) };
}

/** Asks for files and keeps them. Gives the last one that worked, or null. */
export async function pickOwnPics(): Promise<OwnPic | null> {
  const files = await new Promise<File[]>((done) => {
    const ask = Object.assign(document.createElement("input"), { type: "file", multiple: true, accept: KINDS.join() });
    ask.onchange = () => done([...(ask.files ?? [])]);
    ask.oncancel = () => done([]);
    ask.click();
  });
  let last: OwnPic | null = null;
  for (const file of files) {
    if (file.size > MOST) {
      toast(`${file.name} is too big. Up to 60 MB works.`);
      continue;
    }
    try {
      if (!KINDS.includes(file.type)) throw new Error(file.type);
      const had = useOwnPics.getState().list;
      const pic: OwnPic = { id: Math.max(Date.now(), (had.at(-1)?.id ?? 0) + 1), name: file.name.replace(/\.\w+$/, ""), file: new Blob([file], { type: file.type }), ...(await look(file)) };
      await run("readwrite", (s) => s.put(pic));
      useOwnPics.setState({ list: [...had, pic] });
      last = pic;
    } catch (e) {
      console.warn("[kairos] own picture", e);
      toast((e as Error).name === "QuotaExceededError" ? "There's no room left on this PC for it" : `Kairos can't show ${file.name}`);
    }
  }
  return last;
}

export async function removeOwnPic(pic: OwnPic) {
  await run("readwrite", (s) => s.delete(pic.id));
  const list = useOwnPics.getState().list.filter((p) => p.id !== pic.id);
  useOwnPics.setState({ list });
  if (useSettings.getState().mine === pic.id) useSettings.getState().set({ mine: list.at(-1)?.id ?? 0 });
  toast(`Removed ${pic.name}`, { label: "Undo", run: () => void run("readwrite", (s) => s.put(pic)).then(() => useOwnPics.setState((o) => ({ list: [...o.list, pic].sort((a, b) => a.id - b.id) }))) });
}
