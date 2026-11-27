import { handle, readBody, str } from "@/lib/route";
import { createPlayer, db, requireCode } from "@/lib/server";

export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const body = await readBody(req);
    requireCode(body.code);
    const partnerId = typeof body.partnerId === "string" ? body.partnerId : null;
    const id = await createPlayer(db(), str(body.name, "name"), str(body.avatar, "avatar"), partnerId);
    return { player: { id } };
  });
}
