import { handle, int, readBody, str } from "@/lib/route";
import { HttpError, advanceIfDone, db } from "@/lib/server";
import { Match, TournamentState, teamOf } from "@/lib/types";


export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const body = await readBody(req);
    const matchId = str(body.matchId, "matchId");
    const playerId = str(body.playerId, "playerId");
    const action = str(body.action, "action");

    const sb = db();
    const [matchRes, stateRes] = await Promise.all([
      sb.from("matches").select("*").eq("id", matchId).single(),
      sb.from("tournament").select("*").eq("id", 1).single(),
    ]);
    const match = matchRes.data as Match | null;
    const state = stateRes.data as TournamentState | null;
    if (!match || !state) throw new HttpError(404, "Match not found");
    if (match.is_fun) throw new HttpError(400, "Fun rounds are not scored");
    if (match.round !== state.current_round) throw new HttpError(400, "That round is over");
    const myTeam = teamOf(match, playerId);
    if (!myTeam) throw new HttpError(403, "You are not in this game");
    if (match.status === "confirmed") throw new HttpError(400, "Score already locked");

    if (action === "submit") {
      const scoreA = int(body.scoreA, "score", 0, 99);
      const scoreB = int(body.scoreB, "score", 0, 99);
      const { error } = await sb
        .from("matches")
        .update({ score_a: scoreA, score_b: scoreB, status: "proposed", submitted_by: playerId })
        .eq("id", matchId);
      if (error) throw new Error(error.message);
    } else if (action === "confirm") {
      if (match.status !== "proposed" || !match.submitted_by) throw new HttpError(400, "Nothing to accept");
      if (teamOf(match, match.submitted_by) === myTeam) {
        throw new HttpError(403, "The other team must accept the score");
      }
      const { error } = await sb.from("matches").update({ status: "confirmed" }).eq("id", matchId);
      if (error) throw new Error(error.message);
      await advanceIfDone(sb);
    } else if (action === "reject") {
      if (match.status !== "proposed") throw new HttpError(400, "Nothing to reject");
      const { error } = await sb
        .from("matches")
        .update({ status: "open", submitted_by: null })
        .eq("id", matchId);
      if (error) throw new Error(error.message);
    } else {
      throw new HttpError(400, "Unknown action");
    }
    return { ok: true };
  });
}
