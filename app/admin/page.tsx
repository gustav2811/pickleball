"use client";

import Link from "next/link";
import { ReactNode, useState, useSyncExternalStore } from "react";
import { Btn, Card, ErrorBar, Leaderboard } from "@/components/ui";
import { api, useSnapshot } from "@/lib/client";
import { FORMATS, formatOf, recommendedRounds } from "@/lib/format";
import { computeStandings } from "@/lib/standings";
import { AVATARS, FormatId, Match, Player, courtLabel } from "@/lib/types";

const PW_KEY = "americano-admin-pw";

const subscribePw = (cb: () => void): (() => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};

type Send = (action: string, extra?: Record<string, unknown>) => Promise<void>;

const inputCls = "field !py-3 !text-lg";

function MatchEditor({
  match,
  players,
  send,
  courtName,
}: {
  match: Match;
  players: Player[];
  send: Send;
  courtName: string;
}): ReactNode {
  const [slots, setSlots] = useState({ a1: match.a1 ?? "", a2: match.a2 ?? "", b1: match.b1 ?? "", b2: match.b2 ?? "" });
  const [a, setA] = useState(String(match.score_a ?? ""));
  const [b, setB] = useState(String(match.score_b ?? ""));

  const select = (key: keyof typeof slots): ReactNode => (
    <select
      value={slots[key]}
      onChange={(e) => setSlots({ ...slots, [key]: e.target.value })}
      className={inputCls}
    >
      <option value="">—</option>
      {players.map((p) => (
        <option key={p.id} value={p.id}>
          {p.avatar} {p.name}
        </option>
      ))}
    </select>
  );

  return (
    <Card className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="disp text-3xl">
          Court {courtName} {match.is_fun ? "(fun)" : ""}
        </span>
        <span className="rect-tag">{match.status}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {select("a1")}
        {select("b1")}
        {select("a2")}
        {select("b2")}
      </div>
      <Btn variant="ghost" className="min-h-12 text-base" onClick={() => void send("edit_match", { matchId: match.id, ...slots })}>
        Save players
      </Btn>
      {!match.is_fun && (
        <>
          {match.status === "proposed" && (
            <Btn className="min-h-12 text-base" onClick={() => void send("approve", { matchId: match.id })}>
              Approve {match.score_a}–{match.score_b}
            </Btn>
          )}
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} inputMode="numeric" placeholder="Team A" value={a} onChange={(e) => setA(e.target.value)} />
            <input className={inputCls} inputMode="numeric" placeholder="Team B" value={b} onChange={(e) => setB(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Btn
              className="min-h-12 text-base"
              onClick={() => void send("set_score", { matchId: match.id, scoreA: Number(a), scoreB: Number(b) })}
            >
              Set score
            </Btn>
            <Btn variant="ghost" className="min-h-12 text-base" onClick={() => void send("clear_score", { matchId: match.id })}>
              Clear
            </Btn>
          </div>
        </>
      )}
    </Card>
  );
}

function AdminPanel({ password, onLogout }: { password: string; onLogout: () => void }): ReactNode {
  const { snap, refresh } = useSnapshot(3000);
  const [error, setError] = useState<string | null>(null);
  // null = untouched: show what is saved, so "Update" never overwrites with stale defaults
  const [formatInput, setFormat] = useState<FormatId | null>(null);
  const [roundsInput, setRounds] = useState<string | null>(null);
  const [courtsInput, setCourts] = useState<string | null>(null);
  const [namesInput, setNames] = useState<string | null>(null);
  const [viewRound, setViewRound] = useState<number | null>(null);
  const [newName, setNewName] = useState("");
  const [newAvatar, setNewAvatar] = useState(AVATARS[0]);
  const [newPartner, setNewPartner] = useState("");
  const [pairA, setPairA] = useState("");
  const [pairB, setPairB] = useState("");

  const send: Send = async (action, extra = {}) => {
    setError(null);
    try {
      await api("/api/admin", { password, action, ...extra });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  };

  const confirmThen = (msg: string, fn: () => Promise<void>): void => {
    if (window.confirm(msg)) void fn();
  };

  if (!snap) return <p className="p-6 text-xl">Loading…</p>;
  const { state, players, matches } = snap;
  const active = players.filter((p) => p.active);
  const lobby = state.phase === "lobby";
  // before the start the picker decides; after it the saved format is fixed
  const format = FORMATS[(lobby ? formatInput : null) ?? formatOf(state).id];
  const suggestedRounds = recommendedRounds(active.length, format);
  const rounds = roundsInput ?? String(lobby && suggestedRounds ? suggestedRounds : state.total_rounds);
  const courts = courtsInput ?? String(state.courts);
  const courtNames = namesInput ?? (state.court_names ?? "").split(",").join(", ");
  const round = viewRound ?? state.current_round;
  const roundMatches = matches.filter((m) => m.round === round);
  const standings = computeStandings(players, matches, format.id);
  const pending =
    state.phase === "playing"
      ? matches.filter((m) => m.round === state.current_round && !m.is_fun && m.status !== "confirmed")
      : [];

  return (
    <div className="flex h-dvh flex-col gap-4 overflow-y-auto p-4 pb-16">
      <div className="flex items-center justify-between">
        <Link href="/" className="pill !min-h-12 !px-5 !text-base">
          ← Home
        </Link>
        <button onClick={onLogout} className="underline">
          Log out
        </button>
      </div>
      <h1 className="disp text-5xl">Admin 🎂</h1>
      <ErrorBar message={error} />

      {pending.length > 0 && (
        <Card className="flex flex-col gap-3">
          <p className="label !text-sm">Waiting on scores · round {state.current_round}</p>
          {pending.map((m) => (
            <div key={m.id} className="rule-soft flex items-center justify-between gap-2 pb-2">
              <div>
                <div className="disp text-2xl">Court {courtLabel(state, m.court)}</div>
                <div className="text-base">
                  {m.status === "proposed" ? `Proposed ${m.score_a}–${m.score_b}` : "No score yet"}
                </div>
              </div>
              {m.status === "proposed" && (
                <Btn className="!min-h-12 !px-5 text-base" onClick={() => void send("approve", { matchId: m.id })}>
                  Approve
                </Btn>
              )}
            </div>
          ))}
          <p className="text-sm">Enter a score for any court in the round list below.</p>
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <p className="label !text-sm">
          {state.phase} · round {state.current_round}/{state.total_rounds} · {active.length} players
        </p>
        <label className="label flex flex-col gap-1">
          Format
          <select
            className={inputCls}
            value={format.id}
            disabled={!lobby}
            onChange={(e) => {
              setFormat(e.target.value as FormatId);
              setRounds(null);
              void send("set_format", { format: e.target.value });
            }}
          >
            {Object.values(FORMATS).map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        {format.fixedSchedule && (
          <p className="text-sm">
            {format.totalPoints} points per match, each player serves {format.servesPerPlayer} in a row, no timer. All rounds are drawn
            at the start.
            {suggestedRounds
              ? ` ${suggestedRounds} rounds = everyone partners everyone once.`
              : " With this many players some sit out each round."}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <label className="label flex flex-col gap-1">
            Rounds
            <input className={inputCls} inputMode="numeric" value={rounds} onChange={(e) => setRounds(e.target.value)} />
          </label>
          <label className="label flex flex-col gap-1">
            Courts
            <input className={inputCls} inputMode="numeric" value={courts} onChange={(e) => setCourts(e.target.value)} />
          </label>
        </div>
        <label className="label flex flex-col gap-1">
          Court names (optional, in order)
          <input
            className={inputCls}
            value={courtNames}
            placeholder="21-26  or  A, B, C"
            onChange={(e) => setNames(e.target.value)}
          />
        </label>
        <p className="text-sm">Shown as &quot;Court 21&quot;. Blank = 1, 2, 3… Takes effect immediately on all phones.</p>
        {state.phase === "lobby" && (
          <Btn onClick={() => void send("start", { format: format.id, totalRounds: Number(rounds), courts: Number(courts), courtNames })}>
            Start tournament
          </Btn>
        )}
        {state.phase !== "lobby" && (
          <Btn variant="ghost" onClick={() => void send("settings", { totalRounds: Number(rounds), courts: Number(courts), courtNames })}>
            Update rounds / courts
          </Btn>
        )}
        {state.phase === "playing" && (
          <>
            <Btn
              variant="ghost"
              onClick={() =>
                confirmThen(
                  format.fixedSchedule
                    ? "Re-draw this round and every round after it? Scores in this round are lost. Use it after adding or removing a player."
                    : "Re-roll this round? Scores in it are lost.",
                  () => send("regen"),
                )
              }
            >
              {format.fixedSchedule ? "Re-draw this + later rounds" : "Re-roll this round"}
            </Btn>
            <Btn variant="ghost" onClick={() => confirmThen("Skip to next round even if scores are missing?", () => send("force_next"))}>
              Force next round
            </Btn>
            {state.total_rounds > state.current_round && (
              <Btn
                variant="ghost"
                onClick={() =>
                  confirmThen(
                    `Make round ${state.current_round} the last one? The tournament finishes once its scores are in, and later rounds are dropped.`,
                    () => send("settings", { totalRounds: state.current_round, courts: state.courts }),
                  )
                }
              >
                Make this the last round
              </Btn>
            )}
            <Btn
              variant="ghost"
              onClick={() =>
                confirmThen(
                  pending.length > 0
                    ? `End the tournament now? ${pending.length} match(es) in this round have no confirmed score, so those players will have one game fewer. Use "Make this the last round" to finish fairly.`
                    : "End the tournament now?",
                  () => send("finish"),
                )
              }
            >
              End tournament now
            </Btn>
          </>
        )}
        <Btn variant="danger" onClick={() => confirmThen("Delete ALL players and games?", () => send("reset"))}>
          Reset everything
        </Btn>
      </Card>

      {state.current_round > 0 && (
        <>
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: format.fixedSchedule ? state.total_rounds : state.current_round }, (_, i) => i + 1).map((r) => (
              <button
                key={r}
                onClick={() => setViewRound(r)}
                className={`badge !h-14 !w-14 text-2xl ${r === round ? "bg-ink text-paper" : ""}`}
              >
                {r}
              </button>
            ))}
          </div>
          {roundMatches.map((m) => (
            <MatchEditor courtName={courtLabel(state, m.court)} key={`${m.id}-${m.status}-${m.score_a}-${m.score_b}-${m.a1}-${m.a2}-${m.b1}-${m.b2}`} match={m} players={players} send={send} />
          ))}
        </>
      )}

      <h2 className="rule disp mt-4 pb-2 text-4xl">Players</h2>
      {players.map((p) => (
        <Card key={p.id} className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <select
              value={p.avatar}
              onChange={(e) => void send("update_player", { playerId: p.id, avatar: e.target.value })}
              className="field !w-auto !p-2 !text-2xl"
            >
              {AVATARS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
            <input
              defaultValue={p.name}
              onBlur={(e) => e.target.value !== p.name && void send("update_player", { playerId: p.id, name: e.target.value })}
              className={inputCls}
            />
          </div>
          <p>
            Partner: {players.find((x) => x.id === p.partner_id)?.name ?? "none"}
            {!p.active && " · sitting out (score kept)"}
          </p>
          <div className="grid grid-cols-3 gap-2">
            <Btn
              variant={p.active ? "ghost" : "danger"}
              className="min-h-12 text-sm"
              onClick={() => void send("update_player", { playerId: p.id, active: !p.active })}
            >
              {p.active ? "Take out" : "Put back in"}
            </Btn>
            <Btn variant="ghost" className="min-h-12 text-sm" onClick={() => void send("update_player", { playerId: p.id, unpartner: true })}>
              Unpair
            </Btn>
            <Btn
              variant="danger"
              className="min-h-12 text-sm"
              onClick={() => confirmThen(`Delete ${p.name}? Their scores are wiped and they can rejoin from scratch.`, () => send("delete_player", { playerId: p.id }))}
            >
              Delete
            </Btn>
          </div>
        </Card>
      ))}

      <Card className="flex flex-col gap-2">
        <p className="label">Add a player (no phone)</p>
        <input className={inputCls} placeholder="Name" value={newName} onChange={(e) => setNewName(e.target.value)} />
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <select value={newAvatar} onChange={(e) => setNewAvatar(e.target.value)} className="field !w-auto !p-2 !text-2xl">
            {AVATARS.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          <select value={newPartner} onChange={(e) => setNewPartner(e.target.value)} className={inputCls}>
            <option value="">No partner</option>
            {players
              .filter((p) => !p.partner_id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.avatar} {p.name}
                </option>
              ))}
          </select>
        </div>
        <Btn
          disabled={!newName.trim()}
          onClick={() =>
            void send("add_player", { name: newName, avatar: newAvatar, partnerId: newPartner }).then(() => {
              setNewName("");
              setNewPartner("");
              setNewAvatar(AVATARS[Math.floor(Math.random() * AVATARS.length)]);
            })
          }
        >
          Add player
        </Btn>
        {state.phase === "playing" && (
          <p className="text-sm">
            {format.fixedSchedule
              ? "The schedule is already drawn: use “Re-draw this + later rounds” to include them."
              : "They slot into the next round."}
          </p>
        )}
      </Card>

      <Card className="flex flex-col gap-2">
        <p className="label">Pair two players</p>
        {[
          [pairA, setPairA],
          [pairB, setPairB],
        ].map(([val, set], i) => (
          <select
            key={i}
            value={val as string}
            onChange={(e) => (set as (v: string) => void)(e.target.value)}
            className={inputCls}
          >
            <option value="">Pick player</option>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.avatar} {p.name}
              </option>
            ))}
          </select>
        ))}
        <Btn
          variant="ghost"
          disabled={!pairA || !pairB}
          onClick={() => void send("pair", { playerId: pairA, partnerId: pairB })}
        >
          Pair them
        </Btn>
      </Card>

      <h2 className="rule disp mt-4 pb-2 text-4xl">Leaderboard</h2>
      <Leaderboard standings={standings} players={players} mode="players" format={format.id} />
    </div>
  );
}

export default function AdminPage(): ReactNode {
  const password = useSyncExternalStore(
    subscribePw,
    () => sessionStorage.getItem(PW_KEY),
    () => null,
  );
  const [, bump] = useState(0);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (password) {
    return (
      <AdminPanel
        password={password}
        onLogout={() => {
          sessionStorage.removeItem(PW_KEY);
          bump((n) => n + 1);
        }}
      />
    );
  }

  const login = async (): Promise<void> => {
    try {
      await api("/api/admin", { password: input, action: "check" });
      sessionStorage.setItem(PW_KEY, input);
      bump((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  };

  return (
    <main className="flex flex-col gap-4 p-4 pt-16">
      <h1 className="disp text-6xl">Admin</h1>
      <input
        type="password"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        className={inputCls}
        placeholder="Password"
      />
      <ErrorBar message={error} />
      <Btn variant="dark" onClick={() => void login()}>
        Log in
      </Btn>
    </main>
  );
}
