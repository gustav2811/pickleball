import { handle, int, readBody, str } from "@/lib/route";
import {
  HttpError,
  advanceIfDone,
  db,
  regenerateCurrentRound,
  requireAdmin,
  startTournament,
} from "@/lib/server";


const nullableId = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const body = await readBody(req);
    requireAdmin(body.password);
    const action = str(body.action, "action");
    const sb = db();
    const check = (error: { message: string } | null): void => {
      if (error) throw new Error(error.message);
    };

    switch (action) {
      case "check":
        break;
      case "start":
        await startTournament(sb, int(body.totalRounds, "rounds", 1, 12), int(body.courts, "courts", 1, 12));
        break;
      case "settings":
        check(
          (
            await sb
              .from("tournament")
              .update({
                total_rounds: int(body.totalRounds, "rounds", 1, 12),
                courts: int(body.courts, "courts", 1, 12),
              })
              .eq("id", 1)
          ).error,
        );
        break;
      case "regen":
        await regenerateCurrentRound(sb);
        break;
      case "force_next":
        await advanceIfDone(sb, true);
        break;
      case "finish":
        check((await sb.from("tournament").update({ phase: "finished" }).eq("id", 1)).error);
        break;
      case "set_score": {
        const scoreA = int(body.scoreA, "score", 0, 99);
        const scoreB = int(body.scoreB, "score", 0, 99);
        check(
          (
            await sb
              .from("matches")
              .update({ score_a: scoreA, score_b: scoreB, status: "confirmed" })
              .eq("id", str(body.matchId, "matchId"))
          ).error,
        );
        await advanceIfDone(sb);
        break;
      }
      case "clear_score":
        check(
          (
            await sb
              .from("matches")
              .update({ score_a: null, score_b: null, status: "open", submitted_by: null })
              .eq("id", str(body.matchId, "matchId"))
          ).error,
        );
        break;
      case "edit_match":
        check(
          (
            await sb
              .from("matches")
              .update({
                a1: nullableId(body.a1),
                a2: nullableId(body.a2),
                b1: nullableId(body.b1),
                b2: nullableId(body.b2),
              })
              .eq("id", str(body.matchId, "matchId"))
          ).error,
        );
        break;
      case "update_player": {
        const id = str(body.playerId, "playerId");
        const patch: Record<string, unknown> = {};
        if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim().slice(0, 24);
        if (typeof body.avatar === "string") patch.avatar = body.avatar;
        if (typeof body.active === "boolean") patch.active = body.active;
        if (body.unpartner === true) {
          check((await sb.from("players").update({ partner_id: null }).eq("partner_id", id)).error);
          patch.partner_id = null;
        }
        check((await sb.from("players").update(patch).eq("id", id)).error);
        break;
      }
      case "pair": {
        const a = str(body.playerId, "playerId");
        const b = str(body.partnerId, "partnerId");
        if (a === b) throw new HttpError(400, "Pick two different players");
        check((await sb.from("players").update({ partner_id: null }).in("partner_id", [a, b])).error);
        check((await sb.from("players").update({ partner_id: b }).eq("id", a)).error);
        check((await sb.from("players").update({ partner_id: a }).eq("id", b)).error);
        break;
      }
      case "delete_player":
        check((await sb.from("players").delete().eq("id", str(body.playerId, "playerId"))).error);
        break;
      case "reset":
        check((await sb.from("matches").delete().neq("round", -1)).error);
        check((await sb.from("players").update({ partner_id: null }).neq("name", "")).error);
        check((await sb.from("players").delete().neq("name", "")).error);
        check(
          (
            await sb
              .from("tournament")
              .update({ phase: "lobby", current_round: 0, round_started_at: null })
              .eq("id", 1)
          ).error,
        );
        break;
      default:
        throw new HttpError(400, "Unknown action");
    }
    return { ok: true };
  });
}
