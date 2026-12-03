"use client";

import { ReactNode, Suspense, useEffect, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { Onboarding, Step } from "@/components/Onboarding";
import { Play } from "@/components/Play";
import { applyFormatTheme } from "@/lib/client";
import { FORMATS } from "@/lib/format";
import { AVATARS, Match, Player, Snapshot } from "@/lib/types";

const NAMES = ["Gustav", "Sam", "Lerato", "Thabo", "Annie", "Mike", "Zoe", "Dan", "Priya", "Jonas", "Nomsa", "Kyle", "Bianca", "Ravi", "Tumi", "Chloe", "Pieter", "Aisha", "Luca", "Mandla", "Sipho", "Hannah"];

const mkPlayers = (n: number): Player[] =>
  NAMES.slice(0, n).map((name, i) => ({
    id: `p${i}`,
    name,
    avatar: AVATARS[i % AVATARS.length],
    partner_id: i === 2 ? "p3" : i === 3 ? "p2" : null,
    active: true,
    created_at: "",
  }));

const base = { is_fun: false, score_a: null, score_b: null, status: "open", submitted_by: null } as const;
const m = (court: number, ids: string[], extra: Partial<Match> = {}): Match => ({
  id: `m${court}-${extra.round ?? 2}`, round: 2, court, a1: ids[0], a2: ids[1], b1: ids[2], b2: ids[3], ...base, ...extra,
});

/** a full round 1 for n players, scores randomised deterministically */
const history = (n: number): Match[] =>
  Array.from({ length: Math.floor(n / 4) }, (_, c) =>
    m(c + 1, [`p${c * 4}`, `p${c * 4 + 1}`, `p${c * 4 + 2}`, `p${c * 4 + 3}`], {
      round: 1,
      score_a: 11,
      score_b: (c * 3) % 10,
      status: "confirmed",
    }),
  );

const Now = (): number => Date.now();

function Screen(): ReactNode {
  const s = useSearchParams().get("s") ?? "playing";
  const padel = s.startsWith("padel");
  useEffect(() => applyFormatTheme(padel ? "padel" : "pickleball"), [padel]);
  const big = s.endsWith("22");
  const players = mkPlayers(big ? 22 : 8);
  const hist = history(big ? 22 : 8);
  const cur: Match[] = [m(1, ["p0", "p4", "p2", "p6"]), m(2, ["p1", "p5", "p3", "p7"])];
  const accept = [m(1, ["p0", "p4", "p2", "p6"], { score_a: 11, score_b: 0, status: "proposed", submitted_by: "p2" })];
  const phase = s === "lobby" || s === "lobby22" ? "lobby" : s === "finished" ? "finished" : "playing";
  let matches =
    s === "accept" ? [...hist, ...accept] : s === "lobby" || s === "lobby22" ? [] : [...hist, ...(phase === "finished" ? [] : cur)];
  if (padel) {
    // round 1 played (24 points each), round 2 live, round 3 already drawn
    const done = (round: number, ids: string[], a: number, court: number): Match =>
      m(court, ids, { round, score_a: a, score_b: 24 - a, status: "confirmed" });
    const r1 = [done(1, ["p0", "p1", "p2", "p3"], 15, 1), done(1, ["p4", "p5", "p6", "p7"], 9, 2)];
    const r3 = [m(1, ["p0", "p2", "p4", "p6"], { round: 3 }), m(2, ["p1", "p3", "p5", "p7"], { round: 3 })];
    const r2 =
      s === "padel-accept"
        ? [m(1, ["p0", "p4", "p2", "p6"], { score_a: 14, score_b: 10, status: "proposed", submitted_by: "p2" }), cur[1]]
        : cur;
    matches = [...r1, ...r2, ...r3];
  }

  const scene = s.replace(/^padel-/, "");
  if (["join", "who", "new"].includes(scene)) {
    const step: Step = scene === "join" ? "code" : scene === "who" ? "who" : "new";
    return (
      <main className="h-dvh p-5">
        <Onboarding players={mkPlayers(20)} format={FORMATS[padel ? "padel" : "pickleball"]} onDone={() => undefined} onBadgeTap={() => undefined} initialStep={step} />
      </main>
    );
  }

  const snap: Snapshot = {
    state: {
      id: 1,
      format: padel ? "padel" : "pickleball",
      phase,
      current_round: 2,
      total_rounds: padel ? 7 : 6,
      courts: 6,
      round_started_at: new Date(Now() - 200_000).toISOString(),
    },
    players,
    matches,
    serverTime: 0,
  };
  return (
    <Play
      snap={snap}
      skew={0}
      me={players[0]}
      refresh={async () => undefined}
      onLeave={() => undefined}
      initialTab={s.startsWith("scores") || s === "padel-scores" ? "scores" : "court"}
    />
  );
}

export default function ScreenPage(): ReactNode {
  const mounted = useSyncExternalStore(() => () => undefined, () => true, () => false);
  if (!mounted) return null;
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
