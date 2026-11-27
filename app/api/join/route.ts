import { handle, readBody, str } from "@/lib/route";
import { HttpError, db, requireCode } from "@/lib/server";
import { AVATARS, Player } from "@/lib/types";


export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const body = await readBody(req);
    requireCode(body.code);
    const name = str(body.name, "name").slice(0, 24);
    const avatar = str(body.avatar, "avatar");
    if (!AVATARS.includes(avatar)) throw new HttpError(400, "Bad avatar");
    const partnerId = typeof body.partnerId === "string" ? body.partnerId : null;

    const sb = db();
    if (partnerId) {
      const partner = await sb.from("players").select("*").eq("id", partnerId).single();
      const p = partner.data as Player | null;
      if (!p) throw new HttpError(400, "Partner not found");
      if (p.partner_id) throw new HttpError(400, `${p.name} already has a partner`);
    }

    const created = await sb
      .from("players")
      .insert({ name, avatar, partner_id: partnerId })
      .select()
      .single();
    if (created.error) throw new Error(created.error.message);
    const player = created.data as Player;

    if (partnerId) {
      const link = await sb.from("players").update({ partner_id: player.id }).eq("id", partnerId);
      if (link.error) throw new Error(link.error.message);
    }
    return { player };
  });
}
