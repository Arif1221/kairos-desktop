/** Splits text into what a reader sees as letters; keeps joined ones (Hindi, emoji) whole. */
export const CLUSTERS = new Intl.Segmenter(undefined, { granularity: "grapheme" });
