"use client";

import { ReactNode, useCallback, useState, useSyncExternalStore } from "react";
import { Onboarding } from "@/components/Onboarding";
import { Play } from "@/components/Play";
import { EmojiRain } from "@/components/ui";
import { useSnapshot } from "@/lib/client";
import { formatOf } from "@/lib/format";

const STORAGE_KEY = "americano-player-id";

const subscribe = (cb: () => void): (() => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};

export default function Home(): ReactNode {
  const { snap, error, refresh, skew } = useSnapshot();
  const storedId = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(STORAGE_KEY),
    () => null,
  );
  const [, bump] = useState(0);
  const [taps, setTaps] = useState(0);
  const [rain, setRain] = useState(false);

  const setPlayer = useCallback(
    (id: string | null) => {
      if (id) localStorage.setItem(STORAGE_KEY, id);
      else localStorage.removeItem(STORAGE_KEY);
      bump((n) => n + 1);
      void refresh();
    },
    [refresh],
  );

  const me = snap?.players.find((p) => p.id === storedId);

  // Easter egg: tap the badge 7 times
  const tapBadge = (): void => {
    const n = taps + 1;
    setTaps(n);
    if (n >= 7) {
      setTaps(0);
      setRain(true);
    }
  };

  if (!snap) {
    return <main className="p-6 text-center text-2xl">{error ?? "Loading…"}</main>;
  }

  const format = formatOf(snap.state);

  if (me) {
    return <Play snap={snap} skew={skew} me={me} refresh={refresh} onLeave={() => setPlayer(null)} />;
  }

  return (
    <main className="h-dvh p-5">
      {rain && <EmojiRain onDone={() => setRain(false)} emojis={format.brand.rain} />}
      <Onboarding players={snap.players} format={format} onDone={setPlayer} onBadgeTap={tapBadge} />
    </main>
  );
}
