import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { generateRound } from "./pairing";
import { Match, Player, Snapshot, TournamentState } from "./types";

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export function db(): SupabaseClient {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function requireAdmin(password: unknown): void {
  if (typeof password !== "string" || password !== env("ADMIN_PASSWORD")) {
    throw new HttpError(401, "Wrong admin password");
  }
}

export function requireCode(code: unknown): void {
  if (typeof code !== "string" || code.trim() !== env("JOIN_CODE")) {
    throw new HttpError(401, "Wrong code");
  }
}

function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  if (result.data === null) throw new Error("No data returned");
  return result.data;
}

export async function loadSnapshot(sb: SupabaseClient): Promise<Snapshot> {
  const [state, players, matches] = await Promise.all([
    sb.from("tournament").select("*").eq("id", 1).single(),
    sb.from("players").select("*").order("created_at"),
    sb.from("matches").select("*").order("round").order("court"),
  ]);
  return {
    state: must<TournamentState>(state),
    players: must<Player[]>(players),
    matches: must<Match[]>(matches),
    serverTime: Date.now(),
  };
}

async function insertMatches(sb: SupabaseClient, rows: ReturnType<typeof generateRound>): Promise<void> {
  const { error } = await sb.from("matches").insert(rows);
  if (error) throw new Error(error.message);
}

export async function startTournament(
  sb: SupabaseClient,
  totalRounds: number,
  courts: number,
): Promise<void> {
  const snap = await loadSnapshot(sb);
  if (snap.state.phase !== "lobby") throw new HttpError(400, "Already started");
  const rows = generateRound(snap.players, [], courts, 1);
  await insertMatches(sb, rows);
  const { error } = await sb
    .from("tournament")
    .update({
      phase: "playing",
      current_round: 1,
      total_rounds: totalRounds,
      courts,
      round_started_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) throw new Error(error.message);
}

/** Re-roll the current round (wipes its scores). */
export async function regenerateCurrentRound(sb: SupabaseClient): Promise<void> {
  const snap = await loadSnapshot(sb);
  if (snap.state.phase !== "playing") throw new HttpError(400, "Not playing");
  const round = snap.state.current_round;
  const history = snap.matches.filter((m) => m.round < round);
  const rows = generateRound(snap.players, history, snap.state.courts, round);
  const del = await sb.from("matches").delete().eq("round", round);
  if (del.error) throw new Error(del.error.message);
  await insertMatches(sb, rows);
  await sb.from("tournament").update({ round_started_at: new Date().toISOString() }).eq("id", 1);
}

/** Move to the next round once every scoring match is confirmed (or when forced). */
export async function advanceIfDone(sb: SupabaseClient, force = false): Promise<void> {
  const snap = await loadSnapshot(sb);
  const { state } = snap;
  if (state.phase !== "playing") return;
  const current = snap.matches.filter((m) => m.round === state.current_round);
  if (!force && current.some((m) => !m.is_fun && m.status !== "confirmed")) return;

  if (state.current_round >= state.total_rounds) {
    await sb.from("tournament").update({ phase: "finished" }).eq("id", 1);
    return;
  }

  const next = state.current_round + 1;
  const rows = generateRound(snap.players, snap.matches, state.courts, next);
  // claim the round first so two simultaneous confirms can't both generate it
  const claim = await sb
    .from("tournament")
    .update({ current_round: next, round_started_at: new Date().toISOString() })
    .eq("id", 1)
    .eq("current_round", state.current_round)
    .select();
  if (claim.error) throw new Error(claim.error.message);
  if (!claim.data || claim.data.length === 0) return;
  await insertMatches(sb, rows);
}
