import { Sql, sql as pooledSql } from "./db";
import { generateRound } from "./pairing";
import { AVATARS, Match, NewMatch, Player, Snapshot, TournamentState } from "./types";

export type { Sql };

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export function db(): Sql {
  env("DATABASE_URL");
  return pooledSql;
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

const iso = (v: unknown): string => new Date(v as string | Date).toISOString();

export async function loadSnapshot(sql: Sql): Promise<Snapshot> {
  // one round trip: the whole tournament as a single JSON row
  const rows = (await sql`
    select
      (select row_to_json(t) from tournament t where t.id = 1) as state,
      (select coalesce(json_agg(p order by p.created_at), '[]'::json) from players p) as players,
      (select coalesce(json_agg(m order by m.round, m.court), '[]'::json) from matches m) as matches`) as {
    state: Record<string, unknown> | null;
    players: Record<string, unknown>[];
    matches: Match[];
  }[];

  const row = rows[0];
  if (!row.state) throw new Error("Tournament row missing. Did you run `npm run db:schema`?");
  const state = {
    ...row.state,
    round_started_at: row.state.round_started_at ? iso(row.state.round_started_at) : null,
  } as unknown as TournamentState;
  const players = row.players.map((p) => ({ ...p, created_at: iso(p.created_at) })) as unknown as Player[];
  return { state, players, matches: row.matches, serverTime: Date.now() };
}

export const insertMatchQueries = (sql: Sql, rows: NewMatch[]) =>
  rows.map(
    (r) =>
      sql`insert into matches (round, court, a1, a2, b1, b2, is_fun)
          values (${r.round}, ${r.court}, ${r.a1}, ${r.a2}, ${r.b1}, ${r.b2}, ${r.is_fun})`,
  );

export async function startTournament(sql: Sql, totalRounds: number, courts: number): Promise<void> {
  const snap = await loadSnapshot(sql);
  if (snap.state.phase !== "lobby") throw new HttpError(400, "Already started");
  const rows = generateRound(snap.players, [], courts, 1);
  await sql.transaction([
    ...insertMatchQueries(sql, rows),
    sql`update tournament
        set phase = 'playing', current_round = 1, total_rounds = ${totalRounds},
            courts = ${courts}, round_started_at = now()
        where id = 1`,
  ]);
}

/** Re-roll the current round (wipes its scores). */
export async function regenerateCurrentRound(sql: Sql): Promise<void> {
  const snap = await loadSnapshot(sql);
  if (snap.state.phase !== "playing") throw new HttpError(400, "Not playing");
  const round = snap.state.current_round;
  const history = snap.matches.filter((m) => m.round < round);
  const rows = generateRound(snap.players, history, snap.state.courts, round);
  await sql.transaction([
    sql`delete from matches where round = ${round}`,
    ...insertMatchQueries(sql, rows),
    sql`update tournament set round_started_at = now() where id = 1`,
  ]);
}

/** Move to the next round once every scoring match is confirmed (or when forced). */
export async function advanceIfDone(sql: Sql, force = false): Promise<void> {
  const snap = await loadSnapshot(sql);
  const { state } = snap;
  if (state.phase !== "playing") return;
  const current = snap.matches.filter((m) => m.round === state.current_round);
  if (!force && current.some((m) => !m.is_fun && m.status !== "confirmed")) return;

  if (state.current_round >= state.total_rounds) {
    await sql`update tournament set phase = 'finished' where id = 1`;
    return;
  }

  const next = state.current_round + 1;
  const rows = generateRound(snap.players, snap.matches, state.courts, next);
  // claim the round first so two simultaneous confirms can't both generate it
  const claim = await sql`
    update tournament set current_round = ${next}, round_started_at = now()
    where id = 1 and current_round = ${state.current_round}
    returning id`;
  if (claim.length === 0) return;
  await sql.transaction(insertMatchQueries(sql, rows));
}

/** Insert a player, optionally pairing them with an unpaired partner. Late joiners are picked up by the next round. */
export async function createPlayer(
  sql: Sql,
  name: string,
  avatar: string,
  partnerId: string | null,
): Promise<string> {
  if (!AVATARS.includes(avatar)) throw new HttpError(400, "Bad avatar");
  if (partnerId) {
    const rows = (await sql`select name, partner_id from players where id = ${partnerId}`) as Pick<
      Player,
      "name" | "partner_id"
    >[];
    if (!rows[0]) throw new HttpError(400, "Partner not found");
    if (rows[0].partner_id) throw new HttpError(400, `${rows[0].name} already has a partner`);
  }
  const created = (await sql`
    insert into players (name, avatar, partner_id) values (${name.slice(0, 24)}, ${avatar}, ${partnerId})
    returning id`) as { id: string }[];
  const id = created[0].id;
  if (partnerId) await sql`update players set partner_id = ${id} where id = ${partnerId}`;
  return id;
}
