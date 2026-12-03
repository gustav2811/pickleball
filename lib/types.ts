export interface Player {
  id: string;
  name: string;
  avatar: string;
  partner_id: string | null;
  active: boolean;
  created_at: string;
}

export type MatchStatus = "open" | "proposed" | "confirmed";

export interface Match {
  id: string;
  round: number;
  court: number;
  a1: string | null;
  a2: string | null;
  b1: string | null;
  b2: string | null;
  is_fun: boolean;
  score_a: number | null;
  score_b: number | null;
  status: MatchStatus;
  submitted_by: string | null;
}

export type NewMatch = Pick<Match, "round" | "court" | "a1" | "a2" | "b1" | "b2" | "is_fun">;

export type Phase = "lobby" | "playing" | "finished";

/** Which tournament rules are in play. See lib/format.ts. */
export type FormatId = "pickleball" | "padel";

export interface TournamentState {
  id: 1;
  /** may be missing before the migration runs; treated as "pickleball" */
  format?: FormatId;
  phase: Phase;
  current_round: number;
  total_rounds: number;
  courts: number;
  /** comma-separated court labels in order; empty means 1..N. May be missing before the migration runs. */
  court_names?: string;
  round_started_at: string | null;
}

export interface Snapshot {
  state: TournamentState;
  players: Player[];
  matches: Match[];
  serverTime: number;
}

export interface Standing {
  playerId: string;
  wins: number;
  losses: number;
  ties: number;
  pf: number;
  pa: number;
  diff: number;
  played: number;
}

export const AVATARS = [
  "🦅", "🥒", "🦄", "🐙", "🦖", "🐸", "🦁", "🐼", "🦊", "🐧", "🦩", "🐨",
  "🦈", "🐝", "🌮", "🍕", "🥑", "🤠", "👽", "🤖", "🧙", "🦸", "🐢", "🦆",
];

export const matchPlayers = (m: Match): string[] =>
  [m.a1, m.a2, m.b1, m.b2].filter((x): x is string => x !== null);

export const teamOf = (m: Match, playerId: string): "a" | "b" | null => {
  if (m.a1 === playerId || m.a2 === playerId) return "a";
  if (m.b1 === playerId || m.b2 === playerId) return "b";
  return null;
};

/** Label for court number n (1-based): the configured name, else the number. */
export const courtLabel = (state: Pick<TournamentState, "court_names">, n: number): string => {
  const names = (state.court_names ?? "").split(",").map((s) => s.trim());
  return names[n - 1] || String(n);
};

/** Turn admin input ("21-26" or "A, B, C") into the stored comma-separated list. */
export function normalizeCourtNames(input: string): string {
  const range = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(input);
  if (range) {
    const [from, to] = [Number(range[1]), Number(range[2])];
    if (to >= from && to - from < 12) {
      return Array.from({ length: to - from + 1 }, (_, i) => String(from + i)).join(",");
    }
  }
  return input
    .split(",")
    .slice(0, 12)
    .map((s) => s.trim().slice(0, 6))
    .join(",")
    .replace(/,+$/, "");
}
