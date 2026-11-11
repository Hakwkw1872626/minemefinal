import { NextResponse } from "next/server";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

// Проверка связи с Supabase. Не раскрывает детали ошибок наружу.
export async function GET() {
  try {
    const [{ ok }] = await db.$queryRaw<{ ok: number }[]>`SELECT 1 AS ok`;
    const migrated = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM "_prisma_migrations"`.catch(() => null);
    return NextResponse.json({ status: "ok", db: ok === 1, migrations: migrated ? Number(migrated[0].n) : null });
  } catch {
    return NextResponse.json({ status: "error", db: false }, { status: 503 });
  }
}
