import { NextResponse } from "next/server";

export const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
export const fail = (code: string, status = 400, extra: object = {}) => json({ ok: false, code, ...extra }, status);

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T | null> {
  if (!req.headers.get("content-type")?.includes("application/json")) return null;
  try { return (await req.json()) as T; } catch { return null; }
}
