"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/** Minimal data hook: runs the loader on mount and whenever deps change; reload() refreshes. */
export function useData<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const latest = useRef(loader);
  useEffect(() => { latest.current = loader; });
  // Deps must be plain values (ids, numbers): they are compared by their JSON text.
  const key = JSON.stringify(deps);
  useEffect(() => {
    let live = true;
    latest.current().then((d) => { if (live) { setData(d); setError(null); } }).catch((e) => live && setError(String(e?.message ?? e)));
    return () => { live = false; };
  }, [key, tick]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}

/** Throws the Supabase error so callers can show it. */
export function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

const noop = () => () => {};
/** Reads one query-string value in a static page (null during prerender). */
export function useQueryParam(name: string): string | null | undefined {
  return useSyncExternalStore(noop, () => new URLSearchParams(window.location.search).get(name), () => undefined);
}
