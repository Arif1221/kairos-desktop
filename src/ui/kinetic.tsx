// Kinetic lyrics, as in the Android app: only the line being sung, set big, each word landing when it's sung.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Word } from "../lib/lyrics";
import { CLUSTERS } from "./lyricsWords";

export const KINETIC = { stack: "Stack", punch: "Punch", blurrise: "Blur rise", drop: "Letter drop" } as const;
export type Kinetic = keyof typeof KINETIC;
export const isKinetic = (s: string): s is Kinetic => s in KINETIC;

const letters = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "").length;
/** The word to set biggest: the longest, and the later one on a tie, as the hook usually lands last. */
export function keyWord(words: string[]): number {
  let best = -1;
  words.forEach((w, i) => {
    if (letters(w) && letters(w) >= (best < 0 ? 0 : letters(words[best]))) best = i;
  });
  return words.length < 3 ? -1 : best;
}
/** Joined scripts and emoji can't be cut into letters, so those words move whole. */
const whole = (s: string) => /[\p{M}\p{Extended_Pictographic}\u0590-\u08ff]/u.test(s);

type Props = { look: Kinetic; words: Word[]; sung: number; state: "now" | "waiting" | "leaving" };

/** One line of big words. Every word has its place from the start, so nothing moves when the next one lands. */
export function KineticLine({ look, words, sung, state }: Props) {
  const key = useMemo(() => keyWord(words.map((w) => w.text)), [words]);
  const block = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // A word wider than the room, or a line taller than it, is set smaller until it fits.
    const el = block.current!;
    const room = el.parentElement!;
    const fit = () => {
      el.style.setProperty("--fit", "1");
      const kids = [...el.children] as HTMLElement[];
      kids.forEach((k) => k.style.setProperty("--w", "1"));
      const widths = kids.map((k) => k.offsetWidth);
      kids.forEach((k, i) => k.style.setProperty("--w", String(Math.min(1, (room.clientWidth * 0.88) / widths[i]))));
      el.style.setProperty("--fit", String(Math.min(1, Math.max(0.35, (room.clientHeight * 0.72) / el.offsetHeight))));
    };
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(room);
    return () => seen.disconnect();
  }, [look, words]);
  useEffect(() => {
    // Stack: the whole block gives a little on every new word.
    if (look === "stack" && state === "now" && sung) block.current!.animate([{ scale: 1 }, { scale: 1.025, offset: 0.15 }, { scale: 1 }], 330);
  }, [look, state, sung]);
  return (
    <div ref={block} className={`kb kb-${look} ${state}`} dir="auto">
      {words.map((w, i) => {
        const text = w.text.trim();
        const on = state !== "now" || i < sung;
        const cls = `kbw ${on ? "on" : ""} ${state === "now" && i < sung - 1 ? "done" : ""} ${i === sung - 1 ? "at" : ""} ${i === sung - 2 ? "was" : ""} ${i === key ? "key" : ""} ${letters(text) <= 3 && /^[\p{Script=Latin}\p{P}]+$/u.test(text) ? "small" : ""}`;
        const parts = look === "drop" && !whole(text) ? [...CLUSTERS.segment(text)].map((c) => c.segment) : null;
        const step = parts ? Math.min(35, (Math.max(0, w.end - w.time) * 600) / Math.max(1, parts.length - 1)) : 0;
        return (
          <span key={i} className={cls} style={{ "--d": `${Math.min(3, Math.max(0.3, w.end - w.time)).toFixed(2)}s`, "--side": i % 2 ? 1 : -1 } as CSSProperties}>
            {parts ? parts.map((p, j) => <span key={j} className="kbl" style={{ animationDelay: `${j * step}ms`, "--turn": j % 2 ? "14deg" : "-14deg" } as CSSProperties}>{p}</span>) : look === "drop" ? <span className="kbl">{text}</span> : text}
          </span>
        );
      })}
    </div>
  );
}

/** The line on screen, and the one before it on its way out. In a break the next line waits, faint. */
export function KineticStage({ look, id, words, sung, waiting }: { look: Kinetic; id: string; words: Word[]; sung: number; waiting: boolean }) {
  const [last, setLast] = useState<{ id: string; words: Word[] } | null>(null);
  const shown = useRef({ id, words });
  useLayoutEffect(() => {
    if (shown.current.id === id) return;
    setLast(shown.current);
    shown.current = { id, words };
    const t = setTimeout(() => setLast(null), 380);
    return () => clearTimeout(t);
  }, [id, words]);
  return (
    <div className="kb-room">
      {last && last.id !== id && <KineticLine key={last.id} look={look} words={last.words} sung={last.words.length} state="leaving" />}
      {words.length > 0 && <KineticLine key={id} look={look} words={words} sung={sung} state={waiting ? "waiting" : "now"} />}
    </div>
  );
}
