import { NextResponse } from "next/server";
import { accessFor } from "@/server/rbac/access";
import { getSession } from "@/server/auth/session";
import { readLocalImage } from "@/server/storage";

// Локальное хранилище фото (только разработка). Файл отдаётся лишь сотрудникам этого магазина.
export async function GET(_req: Request, ctx: { params: Promise<{ shopId: string; name: string }> }) {
  const { shopId, name } = await ctx.params;
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, code: "unauthorized" }, { status: 401 });
  const access = accessFor(session, shopId);
  if (!access || !access.perms.has("products.view")) return NextResponse.json({ ok: false, code: "forbidden" }, { status: 403 });
  const f = await readLocalImage(shopId, name);
  if (!f) return NextResponse.json({ ok: false, code: "not_found" }, { status: 404 });
  return new NextResponse(new Uint8Array(f.buf), { headers: { "Content-Type": f.mime, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" } });
}
