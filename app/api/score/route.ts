import { formatOf } from "@/lib/format";
import { handle, int, readBody, str } from "@/lib/route";
import { HttpError, advanceIfDone, db } from "@/lib/server";
import { Match, teamOf } from "@/lib/types";

export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const body = await readBody(req);
    const matchId = str(body.matchId, "matchId");
    const playerId = str(body.playerId, "playerId");
    const action = str(body.action, "action");

    const sql = db();
    // to_jsonb keeps this working before the `format` column exists
    const rows = (await sql`
      select m.*, t.current_round, to_jsonb(t)->>'format' as format
      from matches m cross join tournament t
      where m.id = ${matchId} and t.id = 1`) as (Match & { current_round: number; format: string | null })[];
    const match = rows[0];
    const state = match ? { current_round: match.current_round } : undefined;
    if (!match || !state) throw new HttpError(404, "Match not found");
    if (match.is_fun) throw new HttpError(400, "Fun rounds are not scored");
    if (match.round !== state.current_round) throw new HttpError(400, "That round is over");
    const myTeam = teamOf(match, playerId);
    if (!myTeam) throw new HttpError(403, "You are not in this game");
    if (match.status === "confirmed") throw new HttpError(400, "Score already locked");

    if (action === "submit") {
      const scoreA = int(body.scoreA, "score", 0, 99);
      const scoreB = int(body.scoreB, "score", 0, 99);
      const { totalPoints } = formatOf(match);
      if (totalPoints !== null && scoreA + scoreB !== totalPoints) {
        throw new HttpError(400, `Scores must add up to ${totalPoints}`);
      }
      await sql`update matches
                set score_a = ${scoreA}, score_b = ${scoreB}, status = 'proposed', submitted_by = ${playerId}
                where id = ${matchId} and status <> 'confirmed'`;
    } else if (action === "confirm") {
      if (match.status !== "proposed" || !match.submitted_by) throw new HttpError(400, "Nothing to accept");
      if (teamOf(match, match.submitted_by) === myTeam) {
        throw new HttpError(403, "The other team must accept the score");
      }
      await sql`update matches set status = 'confirmed' where id = ${matchId} and status = 'proposed'`;
      await advanceIfDone(sql);
    } else if (action === "reject") {
      if (match.status !== "proposed") throw new HttpError(400, "Nothing to reject");
      await sql`update matches set status = 'open', submitted_by = null where id = ${matchId} and status = 'proposed'`;
    } else {
      throw new HttpError(400, "Unknown action");
    }
    return { ok: true };
  });
}
