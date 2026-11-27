import { NextResponse } from "next/server";
import { HttpError } from "./server";

export async function handle(fn: () => Promise<unknown>): Promise<NextResponse> {
  try {
    const data = await fn();
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof HttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const body: unknown = await req.json();
  if (typeof body !== "object" || body === null) throw new HttpError(400, "Bad body");
  return body as Record<string, unknown>;
}

export function str(v: unknown, label: string): string {
  if (typeof v !== "string" || v.trim() === "") throw new HttpError(400, `Missing ${label}`);
  return v.trim();
}

export function int(v: unknown, label: string, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) {
    throw new HttpError(400, `${label} must be ${min}-${max}`);
  }
  return v;
}
