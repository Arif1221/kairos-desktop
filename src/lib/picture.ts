// Pictures in the size they are shown at. The servers keep big originals and cut a copy of any size, so the right
// question gives a sharp picture without loading more than the screen can show.

/** Widths to ask for. A few fixed ones, so a slightly different window finds the copy that is already here. */
const STEPS = [60, 120, 240, 360, 544, 800, 1200, 1600, 1920, 2400, 2880];
const dots = (css: number, scale: number) => STEPS.find((s) => s >= css * scale * 0.97) ?? STEPS[STEPS.length - 1];
/** Screen dots per CSS pixel: 1.25 on a screen that Windows shows at 125%. */
const screen = () => Math.min(3, globalThis.devicePixelRatio || 1);

const GOOGLE = /=(?:w\d+-h\d+(?:-p)?|s\d+)(?=-|$)/;
const VIDEO = /^(https:\/\/i\d?\.ytimg\.com\/vi\/[\w-]+)\/\w+\.jpg.*$/;

/** The same picture for a spot this many CSS pixels wide. With `h` it is cut to that shape around its subject. */
export function picture(url: string | undefined, w: number, h?: number, scale = screen()): string | undefined {
  if (!url) return undefined;
  const px = dots(w, scale);
  if (GOOGLE.test(url)) return url.replace(GOOGLE, h ? `=w${px}-h${Math.round((px * h) / w)}-p` : `=w${px}-h${px}`);
  // Lists get a video's picture as 400x225. Most videos also have a 1280x720 one; see isMissing for the others.
  return px > 360 ? url.replace(VIDEO, "$1/hq720.jpg") : url;
}

/** The big cover in the player. The next song's is loaded ahead, so both must ask for the same one. */
export const playerCover = (url: string | undefined) => picture(url, 900);

/** Done when the picture is here, can't be had, or takes longer than `most` milliseconds. */
export const loadPicture = (src: string | undefined, most: number) => new Promise<void>((done) => {
  if (!src) return done();
  const i = new Image();
  i.referrerPolicy = "no-referrer";
  i.onload = i.onerror = () => done();
  i.src = src;
  setTimeout(done, most);
});

/** For a picture that a video doesn't have, YouTube sends a small grey one instead of an error. */
export const isMissing = (i: HTMLImageElement) => i.naturalWidth === 120 && i.naturalHeight === 90;
