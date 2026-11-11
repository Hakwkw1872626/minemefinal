import { db } from "@/server/db";
import { requireSuperAdmin } from "@/server/auth/session";
import { shopStatsMap, sumStats } from "@/server/stats";

const contains = (q?: string) => (q?.trim() ? { contains: q.trim(), mode: "insensitive" as const } : undefined);

export async function listShops(q?: string) {
  await requireSuperAdmin();
  const c = contains(q);
  const shops = await db.shop.findMany({
    where: c ? { OR: [{ name: c }, { owner: { fullName: c } }, { owner: { login: c } }] } : undefined,
    orderBy: { createdAt: "desc" },
    include: { owner: { select: { fullName: true, login: true } }, _count: { select: { members: { where: { active: true } } } } },
  });
  const stats = await shopStatsMap(shops.map((s) => s.id));
  return shops.map((s) => ({ ...s, stats: stats.get(s.id)! }));
}

export async function getShopDetail(id: string) {
  await requireSuperAdmin();
  const shop = await db.shop.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, fullName: true, login: true, status: true } },
      members: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { id: true, fullName: true, login: true, status: true } }, role: { select: { key: true, name: true } } },
      },
    },
  });
  if (!shop) return null;
  const stats = (await shopStatsMap([id])).get(id)!;
  return { shop, stats };
}

export async function listUsers(q?: string) {
  await requireSuperAdmin();
  const c = contains(q);
  return db.user.findMany({
    where: c ? { OR: [{ fullName: c }, { login: c }] } : undefined,
    orderBy: [{ isSuperAdmin: "desc" }, { createdAt: "desc" }],
    take: 200,
    select: {
      id: true, login: true, fullName: true, status: true, isSuperAdmin: true, createdAt: true, mustChangePassword: true,
      memberships: { select: { isOwner: true, active: true, shop: { select: { name: true } }, role: { select: { key: true, name: true } } } },
    },
  });
}

export async function overviewData() {
  await requireSuperAdmin();
  const [shops, users] = await Promise.all([
    db.shop.findMany({ select: { id: true, name: true, status: true }, orderBy: { createdAt: "desc" } }),
    db.user.count(),
  ]);
  const stats = await shopStatsMap(shops.map((s) => s.id));
  const total = sumStats([...stats.values()]);
  const top = shops
    .map((s) => ({ ...s, stats: stats.get(s.id)! }))
    .sort((a, b) => b.stats.revenueMonth - a.stats.revenueMonth)
    .slice(0, 5);
  return {
    totalShops: shops.length, activeShops: shops.filter((s) => s.status === "ACTIVE").length,
    blockedShops: shops.filter((s) => s.status === "BLOCKED").length, users, total, top,
  };
}
