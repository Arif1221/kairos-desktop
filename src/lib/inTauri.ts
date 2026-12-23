/** False in a plain browser, as during development. */
export const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
