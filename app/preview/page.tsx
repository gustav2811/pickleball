"use client";

import { useSearchParams } from "next/navigation";
import { ReactNode, Suspense, useState, useSyncExternalStore } from "react";

const SCENES = ["join", "who", "new", "lobby", "playing", "accept", "scores", "scores22", "finished", "padel", "padel-accept", "padel-scores", "padel-join", "padel-who", "padel-new"];

const subscribe = (cb: () => void): (() => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};

function Frame({ initial }: { initial: string }): ReactNode {
  const [scene, setScene] = useState(initial);
  const [safari, setSafari] = useState(true);
  const innerH = useSyncExternalStore(subscribe, () => window.innerHeight, () => 900);

  // iPhone 15: 393 x 852. Safari leaves ~680 for the page (status bar + URL bar + home indicator).
  const W = 393;
  const H = 852;
  const top = 54;
  const bottom = safari ? 118 : 34;
  const viewH = H - top - bottom;
  const scale = Math.min(1, (innerH - 90) / (H + 24));

  return (
    <div className="flex h-dvh flex-col items-center bg-neutral-300">
      <div className="flex max-w-full flex-wrap justify-center gap-1 p-2">
        {SCENES.map((t) => (
          <button key={t} onClick={() => setScene(t)} className={`rounded px-2 py-1 text-sm ${t === scene ? "bg-black text-white" : "bg-white"}`}>
            {t}
          </button>
        ))}
        <button onClick={() => setSafari(!safari)} className="rounded bg-white px-2 py-1 text-sm underline">
          {safari ? "in Safari (tap for app mode)" : "app mode (tap for Safari)"}
        </button>
      </div>
      <div style={{ height: (H + 24) * scale, width: (W + 24) * scale }}>
        <div
          className="relative origin-top-left rounded-[64px] bg-black p-3"
          style={{ width: W + 24, height: H + 24, transform: `scale(${scale})`, fontFamily: "system-ui" }}
        >
          <div className="relative overflow-hidden rounded-[52px] bg-[#FAF1E2]" style={{ width: W, height: H }}>
            {/* status bar */}
            <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-9 pt-4 text-[15px] font-semibold text-[#b53d2a]" style={{ height: top }}>
              <span>17:00</span>
              <span className="tracking-widest">●●● ▮</span>
            </div>
            {/* dynamic island */}
            <div className="absolute left-1/2 top-[11px] z-30 h-[34px] w-[120px] -translate-x-1/2 rounded-full bg-black" />
            <iframe
              key={scene + safari}
              title="app"
              src={`/preview/screen?s=${scene}`}
              className="absolute left-0 border-0"
              style={{ top, width: W, height: viewH }}
            />
            {safari && (
              <div className="absolute inset-x-0 bottom-0 z-20 border-t border-black/10 bg-[#f2e5cf]" style={{ height: bottom }}>
                <div className="mx-4 mt-2 rounded-xl bg-black/10 py-2 text-center text-sm text-black/70">🔒 pickle-party.vercel.app</div>
                <div className="mt-3 flex justify-around text-xl text-blue-600">
                  <span>‹</span>
                  <span>›</span>
                  <span>⬆</span>
                  <span>▢</span>
                </div>
              </div>
            )}
            {/* home indicator */}
            <div className="absolute bottom-2 left-1/2 z-30 h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-black" />
          </div>
        </div>
      </div>
    </div>
  );
}

function WithParams(): ReactNode {
  const initial = useSearchParams().get("scene") ?? "playing";
  return <Frame initial={initial} />;
}

export default function Preview(): ReactNode {
  return (
    <Suspense>
      <WithParams />
    </Suspense>
  );
}
