import { FORMATS, formatOf, isFormatId } from "@/lib/format";
import { handle, int, readBody, str } from "@/lib/route";
import { normalizeCourtNames } from "@/lib/types";
import {
  HttpError,
  Sql,
  advanceIfDone,
  createPlayer,
  db,
  loadSnapshot,
  regenerateCurrentRound,
  requireAdmin,
  startTournament,
  syncScheduleToSettings,
} from "@/lib/server";

const nullableId = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const body = await readBody(req);
    requireAdmin(body.password);
    const action = str(body.action, "action");
    const sql = db();

    switch (action) {
      case "check":
        break;
      case "set_format": {
        // saved straight away in the lobby so players who join early already see the right theme and rules
        if (!isFormatId(body.format)) throw new HttpError(400, "Pick a format");
        const saved = await sql`update tournament set format = ${body.format} where id = 1 and phase = 'lobby' returning id`;
        if (saved.length === 0) throw new HttpError(400, "The format is locked once the tournament has started");
        break;
      }
      case "start": {
        if (!isFormatId(body.format)) throw new HttpError(400, "Pick a format");
        await saveCourtNames(sql, body.courtNames);
        await startTournament(sql, int(body.totalRounds, "rounds", 1, 30), int(body.courts, "courts", 1, 12), FORMATS[body.format]);
        break;
      }
      case "settings": {
        await saveCourtNames(sql, body.courtNames);
        const before = await loadSnapshot(sql);
        await sql`update tournament
                  set total_rounds = ${int(body.totalRounds, "rounds", 1, 30)},
                      courts = ${int(body.courts, "courts", 1, 12)}
                  where id = 1`;
        // fixed schedules are drawn up front, so the matches have to follow the new rounds/courts
        if (before.state.phase === "playing" && formatOf(before.state).fixedSchedule) {
          await syncScheduleToSettings(sql, before.state);
        }
        break;
      }
      case "regen":
        await regenerateCurrentRound(sql);
        break;
      case "force_next":
        await advanceIfDone(sql, true);
        break;
      case "finish":
        await sql`update tournament set phase = 'finished' where id = 1`;
        break;
      case "set_score": {
        const scoreA = int(body.scoreA, "score", 0, 99);
        const scoreB = int(body.scoreB, "score", 0, 99);
        await sql`update matches set score_a = ${scoreA}, score_b = ${scoreB}, status = 'confirmed'
                  where id = ${str(body.matchId, "matchId")}`;
        await advanceIfDone(sql);
        break;
      }
      case "approve":
        await sql`update matches set status = 'confirmed'
                  where id = ${str(body.matchId, "matchId")} and status = 'proposed'`;
        await advanceIfDone(sql);
        break;
      case "add_player": {
        const partnerId = nullableId(body.partnerId);
        await createPlayer(sql, str(body.name, "name"), str(body.avatar, "avatar"), partnerId);
        break;
      }
      case "clear_score":
        await sql`update matches set score_a = null, score_b = null, status = 'open', submitted_by = null
                  where id = ${str(body.matchId, "matchId")}`;
        break;
      case "edit_match":
        await sql`update matches
                  set a1 = ${nullableId(body.a1)}, a2 = ${nullableId(body.a2)},
                      b1 = ${nullableId(body.b1)}, b2 = ${nullableId(body.b2)}
                  where id = ${str(body.matchId, "matchId")}`;
        break;
      case "update_player":
        await updatePlayer(sql, body);
        break;
      case "pair": {
        const a = str(body.playerId, "playerId");
        const b = str(body.partnerId, "partnerId");
        if (a === b) throw new HttpError(400, "Pick two different players");
        await sql.transaction([
          sql`update players set partner_id = null where partner_id in (${a}, ${b})`,
          sql`update players set partner_id = ${b} where id = ${a}`,
          sql`update players set partner_id = ${a} where id = ${b}`,
        ]);
        break;
      }
      case "delete_player":
        await sql`delete from players where id = ${str(body.playerId, "playerId")}`;
        break;
      case "reset":
        await sql.transaction([
          sql`delete from matches`,
          sql`delete from players`,
          sql`update tournament set phase = 'lobby', current_round = 0, round_started_at = null where id = 1`,
        ]);
        break;
      default:
        throw new HttpError(400, "Unknown action");
    }
    return { ok: true };
  });
}

async function saveCourtNames(sql: Sql, value: unknown): Promise<void> {
  if (typeof value !== "string") return;
  const names = normalizeCourtNames(value);
  try {
    await sql`update tournament set court_names = ${names} where id = 1`;
  } catch (err) {
    // blank names + migration not applied yet: nothing to save, don't break start/settings
    if (names === "" && err instanceof Error && /court_names/.test(err.message)) return;
    if (/court_names/.test(err instanceof Error ? err.message : "")) {
      throw new HttpError(500, "Run `npm run db:schema` first (court_names column missing)");
    }
    throw err;
  }
}

async function updatePlayer(sql: Sql, body: Record<string, unknown>): Promise<void> {
  const id = str(body.playerId, "playerId");
  const queries = [];
  if (typeof body.name === "string" && body.name.trim()) {
    queries.push(sql`update players set name = ${body.name.trim().slice(0, 24)} where id = ${id}`);
  }
  if (typeof body.avatar === "string") {
    queries.push(sql`update players set avatar = ${body.avatar} where id = ${id}`);
  }
  if (typeof body.active === "boolean") {
    queries.push(sql`update players set active = ${body.active} where id = ${id}`);
  }
  if (body.unpartner === true) {
    queries.push(sql`update players set partner_id = null where id = ${id} or partner_id = ${id}`);
  }
  if (queries.length > 0) await sql.transaction(queries);
}
