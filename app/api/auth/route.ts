import { handle, readBody } from "@/lib/route";
import { requireCode } from "@/lib/server";


export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const body = await readBody(req);
    requireCode(body.code);
    return { ok: true };
  });
}
