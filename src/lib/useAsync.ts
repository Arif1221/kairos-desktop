// Loads data for a screen and remembers it, so going Back doesn't reload.

import { useEffect, useState } from "react";

const memo = new Map<string, unknown>();

/** Forgets every loaded page, for when a setting changes what YouTube Music would answer. */
export const forgetPages = () => memo.clear();

export type Async<T> = { data?: T; error?: string; loading: boolean; reload: () => void };

export function useAsync<T>(key: string | null, load: () => Promise<T>): Async<T> {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>(() =>
    key && memo.has(key) ? { data: memo.get(key) as T, loading: false } : { loading: !!key },
  );
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!key) return;
    if (nonce === 0 && memo.has(key)) {
      setState({ data: memo.get(key) as T, loading: false });
      return;
    }
    let live = true; // ignore a slow answer once the user has moved on
    setState((s) => ({ data: s.data, loading: true }));
    load()
      .then((data) => {
        memo.set(key, data);
        if (live) setState({ data, loading: false });
      })
      .catch((e: unknown) => {
        if (live) setState({ error: e instanceof Error ? e.message : String(e), loading: false });
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce]);

  return { ...state, reload: () => setNonce((n) => n + 1) };
}
