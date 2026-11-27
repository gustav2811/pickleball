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

export interface TournamentState {
  id: 1;
  phase: Phase;
  current_round: number;
  total_rounds: number;
  courts: number;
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
