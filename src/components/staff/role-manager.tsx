"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Card, ErrorBox, Field, Input } from "@/components/ui/primitives";
import { ConfirmModal, Modal, useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";
import { PermissionsChecklist } from "./permissions-checklist";
import { useRoleLabel } from "./role-label";

type RoleRow = { id: string; key: string | null; name: string; isSystem: boolean; permissions: string[]; members: number };

export function RoleManager({ shopId, roles, actorPerms, canManage }: { shopId: string; roles: RoleRow[]; actorPerms: string[]; canManage: boolean }) {
  const t = useTranslations("staff"); const tc = useTranslations("common");
  const errText = useErrorText(); const roleLabel = useRoleLabel(); const router = useRouter(); const toast = useToast();
  const [editing, setEditing] = useState<RoleRow | "new" | null>(null);
  const [deleting, setDeleting] = useState<RoleRow | null>(null);
  const [name, setName] = useState(""); const [perms, setPerms] = useState<string[]>([]);
  const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null);

  function open(r: RoleRow | "new") {
    setEditing(r); setError(null);
    setName(r === "new" ? "" : r.name); setPerms(r === "new" ? [] : r.permissions);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError(null);
    const isNew = editing === "new";
    const r = await api(isNew ? `/api/shops/${shopId}/roles` : `/api/shops/${shopId}/roles/${(editing as RoleRow).id}`, isNew ? "POST" : "PATCH", { name, permissions: perms });
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); return; }
    setEditing(null); toast.success(tc("saved")); router.refresh();
  }
  async function remove() {
    if (!deleting) return;
    setLoading(true);
    const r = await api(`/api/shops/${shopId}/roles/${deleting.id}`, "DELETE");
    setLoading(false); setDeleting(null);
    if (!r.ok) { toast.error(errText(r.code)); return; }
    toast.success(t("roleDeleted")); router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-muted">{t("rolesHint")}</p>
        {canManage && <Button size="sm" onClick={() => open("new")}><Plus size={16} />{t("newRole")}</Button>}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {roles.map((r) => (
          <Card key={r.id} className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <p className="font-bold">{roleLabel(r)}</p>
              {r.isSystem && <Badge tone="brand"><Lock size={12} />{t("system")}</Badge>}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge>{t("permCount", { count: r.permissions.length })}</Badge>
              <Badge>{t("usedBy", { count: r.members })}</Badge>
            </div>
            {canManage && !r.isSystem && (
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" variant="secondary" onClick={() => open(r)}><Pencil size={16} />{tc("edit")}</Button>
                <Button size="sm" variant="secondary" onClick={() => setDeleting(r)}><Trash2 size={16} />{t("deleteRole")}</Button>
              </div>
            )}
          </Card>
        ))}
      </div>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? t("newRole") : t("editRole")}>
        <form onSubmit={save} className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}
          <Field label={t("roleName")}><Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={40} /></Field>
          <PermissionsChecklist value={perms} onChange={setPerms} allowed={actorPerms} />
          <div className="sticky bottom-0 -mx-5 grid grid-cols-2 gap-3 border-t border-line bg-surface px-5 pt-3">
            <Button type="button" variant="secondary" onClick={() => setEditing(null)}>{tc("cancel")}</Button>
            <Button type="submit" loading={loading}>{tc("save")}</Button>
          </div>
        </form>
      </Modal>
      <ConfirmModal open={!!deleting} onClose={() => setDeleting(null)} onConfirm={remove} loading={loading} danger
        title={t("deleteRole")} message={t("deleteConfirm", { name: deleting?.name ?? "" })} confirmLabel={t("deleteRole")} />
    </div>
  );
}
