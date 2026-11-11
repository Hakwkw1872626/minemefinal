import { requireSuperAdmin } from "@/server/auth/session";
import { Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Avatar, Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { UserActions } from "@/components/admin/status-buttons";
import { SearchBox } from "@/components/search-box";
import { listUsers } from "@/server/admin/queries";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSuperAdmin();
  const { q } = await searchParams;
  const [users, t, tc, tr] = await Promise.all([listUsers(q), getTranslations("users"), getTranslations("common"), getTranslations("roles")]);
  return (
    <>
      <PageHeader title={t("title")} />
      <div className="mb-4"><SearchBox placeholder={t("searchPlaceholder")} /></div>
      {users.length === 0 ? (
        <EmptyState icon={<Users size={26} />} title={tc("nothingFound")} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {users.map((u) => (
            <Card key={u.id} className="space-y-3">
              <div className="flex items-center gap-3">
                <Avatar name={u.fullName} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{u.fullName}</p>
                  <p className="num truncate text-sm text-muted">{u.login}</p>
                </div>
                <Badge tone={u.status === "ACTIVE" ? "success" : "danger"}>{u.status === "ACTIVE" ? tc("active") : tc("blocked")}</Badge>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {u.isSuperAdmin && <Badge tone="brand">Super Admin</Badge>}
                {u.memberships.map((m, i) => (
                  <Badge key={i}>{m.shop.name} · {m.role.key ? tr(m.role.key) : m.role.name}</Badge>
                ))}
                {u.mustChangePassword && <Badge tone="warning">{t("mustChange")}</Badge>}
              </div>
              {!u.isSuperAdmin && <UserActions userId={u.id} name={u.fullName} status={u.status} />}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
