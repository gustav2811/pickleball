"use client";

import Link from "next/link";
import { ReactNode, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { FormatConfig, formatOf, nextServer, serveOrder } from "@/lib/format";
import { computeStandings } from "@/lib/standings";
import { Match, Player, Snapshot, courtLabel, matchPlayers, teamOf } from "@/lib/types";
import { Btn, Card, EmojiRain, ErrorBar, Leaderboard, PlayerChip, Topbar } from "./ui";

const PLAY_SECONDS = 9 * 60;
const ROUND_SECONDS = 10 * 60;

function useClock(skew: number): number {
  const [now, setNow] = useState(() => Date.now() + skew);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + skew), 500);
    return () => clearInterval(t);
  }, [skew]);
  return now;
}

const fmt = (s: number): string => {
  const v = Math.max(0, Math.ceil(s));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
};

function Timer({ startedAt, skew }: { startedAt: string | null; skew: number }): ReactNode {
  const now = useClock(skew);
  if (!startedAt) return null;
  const elapsed = (now - new Date(startedAt).getTime()) / 1000;
  let label = "Play";
  let left = PLAY_SECONDS - elapsed;
  let urgent = false;
  if (elapsed >= PLAY_SECONDS && elapsed < ROUND_SECONDS) {
    label = "Switch + score";
    left = ROUND_SECONDS - elapsed;
    urgent = true;
  } else if (elapsed >= ROUND_SECONDS) {
    label = "Score now";
    left = 0;
    urgent = true;
  }
  return (
    <div className={`card flex items-end justify-between !py-3 ${urgent ? "bg-ink text-paper" : ""}`}>
      <span className="label pb-1">{label}</span>
      <span className="disp text-6xl tabular-nums leading-[0.85]">{fmt(left)}</span>
    </div>
  );
}

function Stepper({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}): ReactNode {
  return (
    <div className="flex items-center gap-2">
      <div className="label w-12">{label}</div>
      <button
        onClick={() => onChange(Math.max(0, value - 1))}
        className="pill !w-20 !px-0 !min-h-16 !text-5xl !font-light !leading-none"
      >
        −
      </button>
      <div className="numeral flex-1 text-center text-[72px] tabular-nums">{value}</div>
      <button
        onClick={() => onChange(Math.min(99, value + 1))}
        className="pill pill-fill !w-20 !px-0 !min-h-16 !text-5xl !font-light !leading-none"
      >
        +
      </button>
    </div>
  );
}

/**
 * Padel scoring: tap a point for whoever won the rally. The total is fixed (24), so the counter also knows
 * who serves (A1, B1, A2, B2, six rallies each) and from which side. The rally log is kept in localStorage so
 * a refresh mid-match loses nothing, and so "Undo" can take back the last tap whichever side it was.
 */
type Side = "mine" | "theirs";

function PadelCounter({
  match,
  me,
  byId,
  format,
  initial,
  busy,
  onSubmit,
}: {
  match: Match;
  me: Player;
  byId: Map<string, Player>;
  format: FormatConfig;
  initial: { mine: number; theirs: number } | null;
  busy: boolean;
  onSubmit: (mine: number, theirs: number) => void;
}): ReactNode {
  const total = format.totalPoints ?? 0;
  const key = `padel-log-${match.id}`;
  const [log, setLog] = useState<Side[]>(() => {
    // editing an already-submitted score: rebuild a log with the right totals
    if (initial) {
      return [...Array<Side>(initial.mine).fill("mine"), ...Array<Side>(initial.theirs).fill("theirs")].slice(0, total);
    }
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
      if (Array.isArray(raw) && raw.every((x) => x === "mine" || x === "theirs")) return (raw as Side[]).slice(0, total);
    } catch {
      // storage unavailable or corrupt: start from zero
    }
    return [];
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(log));
    } catch {
      // storage unavailable: counting still works for this session
    }
  }, [key, log]);

  // keep the screen on while the match is being counted
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const acquire = async (): Promise<void> => {
      try {
        lock = (await navigator.wakeLock?.request("screen")) ?? null;
      } catch {
        // not supported or refused: the phone may sleep, nothing else breaks
      }
    };
    const onVisible = (): void => {
      if (document.visibilityState === "visible") void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, []);

  const mine = log.filter((s) => s === "mine").length;
  const theirs = log.length - mine;
  const played = log.length;
  const done = played >= total;
  const turn = nextServer(match, played, format);
  const iServe = turn?.playerId === me.id;
  const order = serveOrder(match);
  const point = (side: Side): void => setLog((l) => (l.length >= total ? l : [...l, side]));
  const undo = (): void => setLog((l) => l.slice(0, -1));

  const column = (side: Side, title: string, value: number): ReactNode => (
    <div className="flex flex-col items-stretch gap-2">
      <div className="label text-center">{title}</div>
      <div className="numeral text-center text-[64px] tabular-nums leading-none">{value}</div>
      <button
        onClick={() => point(side)}
        disabled={done}
        aria-label={`Point to ${title}`}
        className={`pill !min-h-16 !text-4xl !font-light !leading-none ${side === "mine" ? "pill-fill" : ""}`}
      >
        +1
      </button>
    </div>
  );

  return (
    <div className="flex flex-1 flex-col justify-between gap-3">
      <div className="card serve-panel flex flex-col gap-2 !py-3">
        {turn ? (
          <>
            <div className="flex items-end justify-between gap-2">
              <span className="label">{iServe ? "Your turn" : "Serving now"}</span>
              <span className="text-base tabular-nums">
                {turn.serveNo} of {format.servesPerPlayer} · from the {turn.side}
              </span>
            </div>
            {iServe ? (
              <div className="disp text-4xl">You serve</div>
            ) : (
              <PlayerChip p={turn.playerId ? byId.get(turn.playerId) : undefined} big />
            )}
            <div className="flex flex-wrap gap-x-3 text-xs">
              {order.map((id, i) => {
                const p = id ? byId.get(id) : undefined;
                return (
                  <span key={i} className={i === turn.slot ? "font-bold underline" : "opacity-70"}>
                    {p ? `${p.avatar} ${p.name}` : "—"}
                  </span>
                );
              })}
            </div>
          </>
        ) : (
          <p className="disp py-2 text-center text-2xl">All {total} points played</p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-4">
        {column("mine", "Us", mine)}
        {column("theirs", "Them", theirs)}
      </div>
      <div className="flex items-center gap-3">
        <div
          className="h-2 flex-1 border-[1.5px] border-ink"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={played}
          aria-label="Points played"
        >
          <div className="h-full bg-ink" style={{ width: `${(played / (total || 1)) * 100}%` }} />
        </div>
        <span className="label tabular-nums">
          {played} of {total}
        </span>
        <button onClick={undo} disabled={played === 0} className="pill !min-h-10 !w-auto !px-4 !text-lg">
          Undo
        </button>
      </div>
      <Btn disabled={busy || !done} onClick={() => onSubmit(mine, theirs)}>
        {done ? `Submit ${mine}–${theirs}` : `${total - played} points to go`}
      </Btn>
    </div>
  );
}

function MatchCard({
  match,
  me,
  byId,
  courtName,
  format,
  refresh,
}: {
  match: Match;
  me: Player;
  byId: Map<string, Player>;
  courtName: string;
  format: FormatConfig;
  refresh: () => Promise<void>;
}): ReactNode {
  const myTeam = teamOf(match, me.id);
  const hasScore = match.score_a !== null && match.score_b !== null;
  const [mine, setMine] = useState(hasScore ? (myTeam === "a" ? match.score_a : match.score_b) ?? 0 : 0);
  const [theirs, setTheirs] = useState(hasScore ? (myTeam === "a" ? match.score_b : match.score_a) ?? 0 : 0);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const act = async (action: string, extra: Record<string, unknown> = {}): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/score", { matchId: match.id, playerId: me.id, action, ...extra });
      setEditing(false);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  const myPair = myTeam === "a" ? [match.a1, match.a2] : [match.b1, match.b2];
  const theirPair = myTeam === "a" ? [match.b1, match.b2] : [match.a1, match.a2];
  const myScore = myTeam === "a" ? match.score_a : match.score_b;
  const theirScore = myTeam === "a" ? match.score_b : match.score_a;
  const pickled = format.totalPoints === null && (match.score_a === 0 || match.score_b === 0);
  const submitterTeam = match.submitted_by ? teamOf(match, match.submitted_by) : null;

  const teamBlock = (ids: Array<string | null>, title: string): ReactNode => (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="label">{title}</div>
      {ids.map((id, i) => (
        <PlayerChip key={i} p={id ? byId.get(id) : undefined} />
      ))}
    </div>
  );

  const bigScore = (
    <div className="numeral text-center text-[84px] tabular-nums">
      {myScore}–{theirScore}
    </div>
  );

  let body: ReactNode;
  if (match.is_fun) {
    body = <p className="text-center text-2xl">A fun round. No scoring, just play.</p>;
  } else if (match.status === "confirmed") {
    body = (
      <div className="text-center">
        {bigScore}
        <p className="text-lg">{pickled ? "Pickled! 🥒 " : ""}Locked in. Waiting for the other courts.</p>
      </div>
    );
  } else if (match.status === "proposed" && !editing) {
    const iSubmittedSide = submitterTeam === myTeam;
    body = (
      <div className="flex flex-col gap-3">
        {bigScore}
        {pickled && <p className="disp text-center text-xl">Pickled! 🥒</p>}
        {iSubmittedSide ? (
          <>
            <p className="text-center text-lg">Waiting for the other team to accept.</p>
            <Btn variant="ghost" onClick={() => setEditing(true)}>
              Change score
            </Btn>
          </>
        ) : (
          <>
            <p className="text-center text-lg">Does this look right?</p>
            <Btn disabled={busy} onClick={() => void act("confirm")}>
              Yes, accept
            </Btn>
            <Btn variant="ghost" disabled={busy} onClick={() => void act("reject")}>
              No, that&apos;s wrong
            </Btn>
          </>
        )}
      </div>
    );
  } else if (format.totalPoints !== null) {
    const submitPadel = (m: number, t: number): void =>
      void act("submit", { scoreA: myTeam === "a" ? m : t, scoreB: myTeam === "a" ? t : m });
    body = (
      <PadelCounter
        match={match}
        me={me}
        byId={byId}
        format={format}
        initial={hasScore ? { mine, theirs } : null}
        busy={busy}
        onSubmit={submitPadel}
      />
    );
  } else {
    body = (
      <div className="flex flex-1 flex-col justify-between gap-2">
        <Stepper label="Us" value={mine} onChange={setMine} />
        <Stepper label="Them" value={theirs} onChange={setTheirs} />
        <Btn
          disabled={busy}
          onClick={() =>
            void act("submit", {
              scoreA: myTeam === "a" ? mine : theirs,
              scoreB: myTeam === "a" ? theirs : mine,
            })
          }
        >
          Submit score
        </Btn>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="rule flex items-center gap-4 pb-3">
        <div className="shrink-0">
          <div className="label">{match.is_fun ? "Fun" : "Court"}</div>
          <div className="numeral text-[84px]">{courtName}</div>
        </div>
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-3">
          {teamBlock(myPair, "Your team")}
          {teamBlock(theirPair, "Versus")}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-3">{body}</div>
      <ErrorBar message={error} />
    </div>
  );
}

export function Play({
  snap,
  skew,
  me,
  refresh,
  onLeave,
  initialTab = "court",
}: {
  initialTab?: "court" | "scores";
  snap: Snapshot;
  skew: number;
  me: Player;
  refresh: () => Promise<void>;
  onLeave: () => void;
}): ReactNode {
  const { state, players, matches } = snap;
  const format = formatOf(state);
  const [tab, setTab] = useState<"court" | "scores">(initialTab);
  const [mode, setMode] = useState<"players" | "couples">("players");
  const [dinks, setDinks] = useState(0);
  const [rain, setRain] = useState(false);
  const byId = new Map(players.map((p) => [p.id, p]));
  const standings = computeStandings(players, matches, format.id);
  const current = matches.filter((m) => m.round === state.current_round);
  const mine = current.find((m) => matchPlayers(m).includes(me.id));
  // fixed schedules know the next round already: show who you're with
  const upNext = format.fixedSchedule
    ? matches.find((m) => m.round === state.current_round + 1 && matchPlayers(m).includes(me.id))
    : undefined;
  const nameOf = (id: string | null): string => (id ? byId.get(id)?.name : undefined) ?? "—";
  const nextIAmA = upNext ? teamOf(upNext, me.id) === "a" : false;
  const nextTeam = upNext ? (nextIAmA ? [upNext.a1, upNext.a2] : [upNext.b1, upNext.b2]) : [];
  const nextFoes = upNext ? (nextIAmA ? [upNext.b1, upNext.b2] : [upNext.a1, upNext.a2]) : [];
  const nextPartner = nameOf(nextTeam.find((id) => id !== me.id) ?? null);
  const nextOpponents = nextFoes.map(nameOf).join(" & ");
  const playedBefore = matches.some((m) => matchPlayers(m).includes(me.id));
  const waiting = current.filter((m) => !m.is_fun && m.status !== "confirmed").map((m) => courtLabel(state, m.court));

  const dink = (): void => {
    const n = dinks + 1;
    setDinks(n);
    if (n % 10 === 0) setRain(true);
  };

  let court: ReactNode;
  if (state.phase === "lobby") {
    court = (
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <Topbar title="You're in" tag="lobby" />
        <div className="flex items-center gap-4">
          <span className="text-7xl">{me.avatar}</span>
          <div>
            <div className="disp text-4xl">{me.name}</div>
            <div className="text-lg">Waiting for Gustav to kick off.</div>
          </div>
        </div>
        <Card className="min-h-0 flex-1 overflow-hidden">
          <div className="rule-soft flex justify-between pb-2">
            <span className="label">On the guest list</span>
            <span>{players.filter((p) => p.active).length} players</span>
          </div>
          <div className="flex flex-wrap gap-2 pt-3 text-4xl">
            {players.map((p) => (
              <span key={p.id} title={p.name}>
                {p.avatar}
              </span>
            ))}
          </div>
        </Card>
        <Btn onClick={dink}>
          {format.brand.tap.label}
          {dinks > 0 ? ` · ${dinks}` : ""}
        </Btn>
        {dinks >= 10 && (
          <p className="text-center text-xl">
            {dinks} {format.brand.tap.unit}. Absolute menace. {format.brand.rain[0]}
          </p>
        )}
      </div>
    );
  } else if (state.phase === "finished") {
    const top = standings.slice(0, 3);
    court = (
      <div className="flex min-h-0 flex-1 flex-col justify-between gap-4">
        <Topbar title="Winners" tag="final standings" />
        {top.map((s, i) => {
          const p = byId.get(s.playerId);
          return (
            <div key={s.playerId} className="rule-soft flex items-end gap-4 pb-4">
              <span className="numeral text-7xl">{i + 1}</span>
              <div className="flex-1">
                <div className={`disp ${i === 0 ? "text-4xl" : "text-2xl"}`}>
                  {p?.avatar} {p?.name}
                </div>
                <div className="text-lg">
                  {format.id === "padel"
                    ? `${s.pf} points · ${s.wins} wins`
                    : `${s.wins} wins · ${s.diff > 0 ? `+${s.diff}` : s.diff} points`}
                </div>
              </div>
            </div>
          );
        })}
        <Btn onClick={() => setRain(true)}>🎉 Celebrate</Btn>
      </div>
    );
  } else {
    court = (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex items-center gap-3">
          <span className="badge">{state.current_round}</span>
          <span className="text-xl">
            round {state.current_round} of {state.total_rounds}
          </span>
          <span className="ml-auto text-lg">
            {me.avatar} {me.name}
          </span>
        </div>
        {format.timed && <Timer startedAt={state.round_started_at} skew={skew} />}
        {mine ? (
          <MatchCard
            key={mine.id}
            match={mine}
            me={me}
            byId={byId}
            courtName={courtLabel(state, mine.court)}
            format={format}
            refresh={refresh}
          />
        ) : !me.active ? (
          <Card className="flex flex-col gap-2 text-center">
            <p className="disp text-4xl">Sitting out</p>
            <p className="text-xl">You&apos;re out of the draw. Your points stay on the board.</p>
          </Card>
        ) : !playedBefore ? (
          <Card className="flex flex-col gap-2 text-center">
            <p className="disp text-4xl">You&apos;re in</p>
            <p className="text-xl">Welcome! You&apos;ll be on court next round. Check the rules while you wait.</p>
          </Card>
        ) : (
          <Card className="flex flex-col gap-2 text-center">
            <p className="disp text-4xl">Resting</p>
            <p className="text-xl">Hydrate, cheer on a court. You&apos;re up next round.</p>
          </Card>
        )}
        {upNext && (!mine || mine.status === "confirmed") && (
          <div className="card flex flex-col gap-1 !py-3">
            <div className="label">
              Next up · round {upNext.round} · court {courtLabel(state, upNext.court)}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 text-lg">
              <span>
                With <b>{nextPartner}</b>
              </span>
              <span className="opacity-70">vs {nextOpponents}</span>
            </div>
          </div>
        )}
        <p className="text-center text-sm">
          {waiting.length > 0
            ? `Waiting on a score from court${waiting.length > 1 ? "s" : ""} ${waiting.join(", ")}.`
            : "All scores in. Next round loading…"}
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col">
      {rain && <EmojiRain onDone={() => setRain(false)} emojis={format.brand.rain} />}
      <div className="flex min-h-0 flex-1 flex-col px-5 pb-3 pt-4">
        {tab === "court" ? (
          court
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <Topbar title="Scores" tag="live" />
            {/* couples only exist when partners are fixed; padel partners change every round */}
            {!format.fixedSchedule && (
              <div className="grid grid-cols-2 gap-3">
                <Btn variant={mode === "players" ? "primary" : "ghost"} className="!min-h-12 !text-lg" onClick={() => setMode("players")}>
                  Players
                </Btn>
                <Btn variant={mode === "couples" ? "primary" : "ghost"} className="!min-h-12 !text-lg" onClick={() => setMode("couples")}>
                  Couples
                </Btn>
              </div>
            )}
            <Leaderboard
              standings={standings}
              players={players}
              mode={format.fixedSchedule ? "players" : mode}
              highlightId={me.id}
              format={format.id}
            />
            <div className="flex justify-between text-sm underline opacity-70">
              <button onClick={onLeave}>Not {me.name}? Switch player</button>
              <Link href="/admin">Admin</Link>
            </div>
          </div>
        )}
      </div>
      <nav className="grid shrink-0 grid-cols-3 gap-2 border-t-[1.5px] border-ink bg-paper p-3">
        <Btn variant={tab === "court" ? "primary" : "ghost"} className="!min-h-14" onClick={() => setTab("court")}>
          Court
        </Btn>
        <Btn variant={tab === "scores" ? "primary" : "ghost"} className="!min-h-14" onClick={() => setTab("scores")}>
          Scores
        </Btn>
        <Link href="/rules" className="pill !min-h-14">
          Rules
        </Link>
      </nav>
    </div>
  );
}
