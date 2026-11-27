import { handle } from "@/lib/route";
import { db, loadSnapshot } from "@/lib/server";


export function GET(): Promise<Response> {
  return handle(() => loadSnapshot(db()));
}
