"use client";

import { useCallback, useEffect, useState } from "react";
import { FORMATS, formatOf } from "./format";
import { FormatId, Snapshot } from "./types";

export const FORMAT_STORAGE_KEY = "americano-format";

/** Switch the whole app to a format's look: palette (via data-format), tab title and the phone's browser bar. */
export function applyFormatTheme(id: FormatId): void {
  const root = document.documentElement;
  if (root.dataset.format !== id) root.dataset.format = id;
  document.title = FORMATS[id].brand.title;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", FORMATS[id].brand.themeColor);
  try {
    localStorage.setItem(FORMAT_STORAGE_KEY, id);
  } catch {
    // storage unavailable: the theme just flashes on the next visit
  }
}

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

  const formatId = snap ? formatOf(snap.state).id : null;
  useEffect(() => {
    if (formatId) applyFormatTheme(formatId);
  }, [formatId]);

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
