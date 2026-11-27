"use client";

import { useCallback, useEffect, useState } from "react";
import { Snapshot } from "./types";

export async function api<T = { ok: true }>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data: unknown = await res.json();
  if (!res.ok) {
    const message = (data as { error?: string }).error ?? "Something went wrong";
    throw new Error(message);
  }
  return data as T;
}

export interface SnapshotHook {
  snap: Snapshot | null;
  error: string | null;
  refresh: () => Promise<void>;
  /** serverTime - clientTime, to keep timers honest across phones */
  skew: number;
}

export function useSnapshot(intervalMs = 3000): SnapshotHook {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [skew, setSkew] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const next = await api<Snapshot>("/api/state");
      setSnap(next);
      setSkew(next.serverTime - Date.now());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Offline");
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const t = setInterval(() => void refresh(), intervalMs);
    const onVisible = (): void => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh, intervalMs]);

  return { snap, error, refresh, skew };
}
