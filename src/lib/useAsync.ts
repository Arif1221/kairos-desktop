// Loads data for a screen and remembers it, so going Back doesn't reload.

import { useEffect, useState } from "react";
import { useNet } from "./online";
import { onAwake } from "./rest";
import { useSettings } from "../theme/settings";

const memo = new Map<string, unknown>();
const MOST = 80; // pages; the oldest goes first

function keep(key: string, data: unknown) {
  memo.delete(key);
  memo.set(key, data);
  if (memo.size > MOST) memo.delete(memo.keys().next().value!);
}

/** Forgets every loaded page, for when a setting changes what YouTube Music would answer. */
export const forgetPages = () => memo.clear();

/** The same memory, for a part of a screen that is loaded with others. */
export async function remembered<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (memo.has(key)) return memo.get(key) as T;
  const data = await load();
  keep(key, data);
  return data;
}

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
        if (!(data as { missing?: boolean } | null)?.missing) keep(key, data); // half an answer is asked for again next time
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

  // What failed for want of a connection loads by itself once there is one.
  const missed = !!state.error;
  useEffect(() => {
    if (!missed) return;
    let t = 0;
    const again = () => (t = window.setTimeout(() => setNonce((n) => n + 1), 1000));
    const off = [useNet.subscribe((n, was) => void (n.online && !was.online && again())), useSettings.subscribe((s, was) => void (was.offline && !s.offline && again())), onAwake(() => setNonce((n) => n + 1))];
    return () => {
      clearTimeout(t);
      off.forEach((stop) => stop());
    };
  }, [missed]);

  return { ...state, reload: () => setNonce((n) => n + 1) };
}
