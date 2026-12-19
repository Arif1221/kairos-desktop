export function time(sec: number | undefined): string {
  if (sec == null || !isFinite(sec) || sec < 0) return "–:––";
  const s = Math.floor(sec % 60);
  const m = Math.floor(sec / 60) % 60;
  const h = Math.floor(sec / 3600);
  const ss = s.toString().padStart(2, "0");
  return h ? `${h}:${m.toString().padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function totalTime(secs: (number | undefined)[]): string {
  const t = secs.reduce<number>((a, b) => a + (b ?? 0), 0);
  const h = Math.floor(t / 3600);
  const m = Math.round((t % 3600) / 60);
  return h ? `${h} hr ${m} min` : `${m} min`;
}

export const uid = () => Math.random().toString(36).slice(2, 10);
