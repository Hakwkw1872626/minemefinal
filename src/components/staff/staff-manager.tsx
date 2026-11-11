import { Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Avatar, Badge, Card, EmptyState } from "@/components/ui/primitives";
import { Tabs } from "@/components/ui/tabs";
import type { ShopAccess } from "@/server/rbac/access";
import { listStaff } from "@/server/staff/queries";
import { AddStaffButton } from "./add-staff-button";
import { MemberActions } from "./member-actions";
import { RoleManager } from "./role-manager";

/** Единый блок «Сотрудники и роли»: используется и владельцем магазина, и Super Admin. */
export async function StaffManager({ shopId, access, tab, basePath }: { shopId: string; access: ShopAccess; tab?: string; basePath: string }) {
  const [data, t, tc, tr] = await Promise.all([listStaff(access, shopId), getTranslations("staff"), getTranslations("common"), getTranslations("roles")]);
  const canManage = access.perms.has("staff.manage");
  const canRoles = access.perms.has("roles.manage");
  const actorPerms = [...access.perms];
  const showRoles = tab === "roles" && access.perms.has("roles.manage");
  const label = (r: { key: string | null; name: string }) => (r.key && tr.has(r.key) ? tr(r.key) : r.name);
  const roleLite = data.roles.map((r) => ({ id: r.id, key: r.key, name: r.name, permissions: r.permissions }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {canRoles ? (
          <Tabs items={[
            { href: basePath, label: t("tabStaff"), active: !showRoles },
            { href: `${basePath}?tab=roles`, label: t("tabRoles"), active: showRoles },
          ]} />
        ) : <div />}
        {!showRoles && canManage && <AddStaffButton shopId={shopId} roles={roleLite} actorPerms={actorPerms} />}
      </div>

      {showRoles ? (
        <RoleManager shopId={shopId} roles={data.roles} actorPerms={actorPerms} canManage={canRoles} />
      ) : data.members.length === 0 ? (
        <EmptyState icon={<Users size={26} />} title={t("empty")} hint={t("emptyHint")} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.members.map((m) => {
            const manageable = canManage && !m.isSelf && (!m.isOwner || access.isSuper);
            const blocked = !m.active || m.userBlocked;
            return (
              <Card key={m.id} className="space-y-3">
                <div className="flex items-center gap-3">
                  <Avatar name={m.fullName} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{m.fullName}</p>
                    <p className="num truncate text-sm text-muted">{m.login}</p>
                  </div>
                  <Badge tone={m.isOwner ? "brand" : "neutral"}>{label(m.role)}</Badge>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={blocked ? "danger" : "success"}>{blocked ? tc("blocked") : tc("active")}</Badge>
                  {m.mustChange && <Badge tone="warning">{t("mustChange")}</Badge>}
                  {m.overrides > 0 && <Badge tone="brand">{t("customPerms", { count: m.overrides })}</Badge>}
                </div>
                {manageable && (
                  <MemberActions shopId={shopId} actorPerms={actorPerms} roles={roleLite} canEdit={!m.isOwner}
                    member={{ id: m.id, fullName: m.fullName, roleId: m.role.id, active: m.active, effective: m.effective, isOwner: m.isOwner }} />
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
