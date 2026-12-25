import type { Card, Shelf } from "../yt/types";

/** The album or single with the latest year; YouTube lists albums first, so they win a tie. */
export function newestOf(shelves: Shelf[]): Card | undefined {
  const year = (c: Card) => Number(c.subtitle?.match(/\b(19|20)\d\d\b/)?.[0] ?? 0);
  return shelves.flatMap((s) => s.cards).filter((c) => c.kind === "album" && year(c)).sort((x, y) => year(y) - year(x))[0];
}
