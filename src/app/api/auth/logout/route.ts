import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/server/auth/config";
import { sameOrigin } from "@/server/auth/origin";
import { fail, json } from "@/lib/http";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("forbidden", 403);
  (await cookies()).delete(SESSION_COOKIE);
  return json({ ok: true });
}
