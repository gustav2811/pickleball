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

    const sql = db();
    if (partnerId) {
      const rows = (await sql`select id, name, partner_id from players where id = ${partnerId}`) as Pick<
        Player,
        "id" | "name" | "partner_id"
      >[];
      const partner = rows[0];
      if (!partner) throw new HttpError(400, "Partner not found");
      if (partner.partner_id) throw new HttpError(400, `${partner.name} already has a partner`);
    }

    const created = (await sql`
      insert into players (name, avatar, partner_id) values (${name}, ${avatar}, ${partnerId})
      returning id`) as { id: string }[];
    const id = created[0].id;
    if (partnerId) await sql`update players set partner_id = ${id} where id = ${partnerId}`;
    return { player: { id } };
  });
}
